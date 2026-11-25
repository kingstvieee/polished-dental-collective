export const packages=Object.freeze({essential:Object.freeze({cents:5000,posts:1,videos:0}),enhanced:Object.freeze({cents:11000,posts:2,videos:0}),signature:Object.freeze({cents:30000,posts:3,videos:1})});
export const checkoutEnabled=false;
export function canPublish(member,credits){return member?.kind==='employer'&&member.status==='approved'&&member.keyVerified===true&&Number.isSafeInteger(credits)&&credits>0;}
