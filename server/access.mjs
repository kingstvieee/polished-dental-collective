export function canAccess(member){return !!member && member.status==='approved' && (member.kind==='professional'||(member.kind==='employer'&&member.keyVerified===true));}
export function canReview(actor){return actor?.role==='owner';}
export function canReadCredential(actor,record){return !!actor&&!!record&&(canReview(actor)||actor.id===record.applicantId);}
export function canDiscover(actor,candidate){return canAccess(actor)&&actor.kind==='employer'&&candidate?.kind==='professional'&&candidate.status==='approved'&&candidate.discoverable===true;}
