import { packages } from './packages.mjs';
import { requireThat } from './errors.mjs';
import { transact } from './transactions.mjs';

export async function validatePrices(stripe, prices) {
  await Promise.all(Object.entries(packages).map(async ([plan, limits]) => {
    const price = await stripe.prices.retrieve(prices[plan]);
    if (!price.active || price.currency !== 'cad' || price.unit_amount !== limits.cents ||
        price.recurring?.interval !== 'month' || price.recurring?.interval_count !== 1 ||
        price.recurring?.usage_type !== 'licensed') {
      throw new Error('Stripe price configuration does not match CYNDENTÉ packages');
    }
  }));
}

export function checkout(pool, billing, actor, plan) {
  requireThat(typeof plan === 'string' && Object.hasOwn(packages, plan), 400, 'Invalid package');
  return transact(pool, async db => {
    const { rows: [member] } = await db.query(
      'SELECT status,key_version FROM members WHERE id=$1 FOR UPDATE', [actor.id]);
    requireThat(member?.status === 'approved' && member.key_version === actor.keyVersion, 403, 'Access locked');
    await db.query('INSERT INTO subscriptions(member_id) VALUES($1) ON CONFLICT DO NOTHING', [actor.id]);
    const { rows: [row] } = await db.query('SELECT * FROM subscriptions WHERE member_id=$1 FOR UPDATE', [actor.id]);
    const stripe = billing.stripe;
    if (row.subscription_id) {
      const current = await stripe.subscriptions.retrieve(row.subscription_id);
      requireThat(['canceled', 'incomplete_expired'].includes(current.status), 409, 'Manage your existing subscription first');
    }
    if (row.checkout_id) {
      const previous = await stripe.checkout.sessions.retrieve(row.checkout_id, { expand: ['line_items'] });
      if (previous.status === 'open') {
        if (previous.line_items?.data[0]?.price?.id === billing.prices[plan]) return { url: previous.url };
        await stripe.checkout.sessions.expire(previous.id);
      }
      requireThat(previous.status !== 'complete' || row.subscription_id === previous.subscription, 409, 'Payment confirmation pending');
    }
    const metadata = { cyndenteMember: actor.id };
    const session = await stripe.checkout.sessions.create({
      mode: 'subscription', line_items: [{ price: billing.prices[plan], quantity: 1 }],
      ...(row.customer_id ? { customer: row.customer_id } : { customer_email: actor.email }),
      client_reference_id: actor.id, metadata, subscription_data: { metadata },
      success_url: billing.returnUrl, cancel_url: billing.returnUrl,
    }, { idempotencyKey: `cyndente-checkout-${actor.id}-${row.checkout_id ?? 'first'}` });
    await db.query('UPDATE subscriptions SET checkout_id=$1 WHERE member_id=$2', [session.id, actor.id]);
    return { url: session.url };
  });
}

export async function billingPortal(db, billing, actor) {
  const { rows: [row] } = await db.query('SELECT customer_id FROM subscriptions WHERE member_id=$1', [actor.id]);
  requireThat(row?.customer_id, 404, 'Subscription unavailable');
  const { url } = await billing.stripe.billingPortal.sessions.create({
    customer: row.customer_id, return_url: billing.returnUrl, configuration: billing.portalConfiguration,
  });
  return { url };
}

async function refresh(db, billing, row, subscriptionId, customerId) {
  const current = await billing.stripe.subscriptions.retrieve(subscriptionId, { expand: ['latest_invoice'] });
  requireThat(current.customer === customerId && current.metadata.cyndenteMember === row.member_id, 400, 'Subscription ownership mismatch');
  const [item] = current.items.data;
  const plan = Object.keys(billing.prices).find(key => billing.prices[key] === item?.price.id);
  const invoice = current.latest_invoice;
  const paidLine = item && invoice?.lines?.data.some(line => {
    const subscriptionItem = line.parent?.subscription_item_details;
    const price = line.pricing?.price_details?.price ?? line.price;
    const priceId = typeof price === 'string' ? price : price?.id;
    return (subscriptionItem?.subscription_item ?? line.subscription_item) === item.id &&
      !subscriptionItem?.proration && priceId === item.price.id &&
      line.period.start === item.current_period_start && line.period.end === item.current_period_end;
  });
  const paid = current.status === 'active' && plan && current.items.data.length === 1 &&
    item.quantity === 1 && invoice?.status === 'paid' && invoice.currency === 'cad' &&
    Number.isFinite(item.current_period_end) && paidLine;
  await db.query(`UPDATE subscriptions SET customer_id=$1,subscription_id=$2,plan=$3,paid_until=$4
    WHERE member_id=$5`, [customerId, subscriptionId, paid ? plan : null,
    paid ? new Date(item.current_period_end * 1000) : null, row.member_id]);
}

export async function paymentWebhook(pool, billing, raw, signature) {
  let event;
  try {
    event = billing.stripe.webhooks.constructEvent(raw, signature, billing.webhookSecret);
  } catch {
    requireThat(false, 400, 'Invalid Stripe signature');
  }
  requireThat(event.livemode === billing.live, 400, 'Unexpected Stripe mode');
  const { type, data: { object } } = event;
  return transact(pool, async db => {
    const result = await db.query('INSERT INTO payment_events(id) VALUES($1) ON CONFLICT DO NOTHING', [event.id]);
    if (!result.rowCount) return;
    if (type === 'checkout.session.completed' || type === 'checkout.session.async_payment_succeeded') {
      const { rows: [row] } = await db.query('SELECT * FROM subscriptions WHERE checkout_id=$1 FOR UPDATE', [object.id]);
      if (row && object.mode === 'subscription' && object.client_reference_id === row.member_id &&
          object.subscription && object.customer) {
        await refresh(db, billing, row, object.subscription, object.customer);
      }
      return;
    }
    const subscriptionId = type.startsWith('customer.subscription.') ? object.id
      : type.startsWith('invoice.') ? object.parent?.subscription_details?.subscription || object.subscription : null;
    if (!subscriptionId) return;
    const { rows: [row] } = await db.query('SELECT * FROM subscriptions WHERE subscription_id=$1 FOR UPDATE', [subscriptionId]);
    if (row) await refresh(db, billing, row, subscriptionId, row.customer_id);
  });
}

export async function consumePosting(db, memberId, video) {
  const { rows: [row] } = await db.query(
    'SELECT plan,paid_until FROM subscriptions WHERE member_id=$1 AND paid_until>now() FOR UPDATE', [memberId]);
  requireThat(row && Object.hasOwn(packages, row.plan), 402, 'An active posting subscription is required');
  const limits = packages[row.plan];
  const count = video ? 1 : 0;
  requireThat(count <= limits.videos, 402, 'This package does not include a recruitment video');
  const result = await db.query(`INSERT INTO subscription_usage(member_id,period_end,posts,videos)
    VALUES($1,$2,1,$3) ON CONFLICT(member_id,period_end) DO UPDATE
    SET posts=subscription_usage.posts+1,videos=subscription_usage.videos+excluded.videos
    WHERE subscription_usage.posts<$4 AND subscription_usage.videos+excluded.videos<=$5`,
  [memberId, row.paid_until, count, limits.posts, limits.videos]);
  requireThat(result.rowCount, 402, 'Monthly posting allowance reached');
}

export async function subscriptionDetails(db, memberId) {
  const { rows: [row] } = await db.query(`SELECT CASE WHEN s.paid_until>now() THEN s.plan END AS plan,s.paid_until,s.customer_id IS NOT NULL AS manageable,
    COALESCE(u.posts,0) AS posts,COALESCE(u.videos,0) AS videos
    FROM subscriptions s LEFT JOIN subscription_usage u ON u.member_id=s.member_id AND u.period_end=s.paid_until
    WHERE s.member_id=$1`, [memberId]);
  return row ?? null;
}
