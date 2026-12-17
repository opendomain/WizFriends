// Shared hint permission and progression, used by both tutorial and puzzle pickers.
export const hintIndex = (current, requested, count, nullable = false) => {
 const k=Math.max(0,Math.min(count,Number.isInteger(requested)?requested:0));
 const next=k===current ? Math.max(0,k-1) : k;
 return nullable ? (next ? next-1 : null) : next;
};
export const inspectionAllowed = scene => !!scene && !Array.isArray(scene.mask);
export const faceAllowed = (scene, direction, item) => {
 if (!Array.isArray(scene.mask)) return true;
 if (!scene.mask.includes(direction)) return false;
 const h=(scene.n-1)/2;
 return [item.y===h,item.y===-h,item.z===h,item.z===-h,item.x===-h,item.x===h][direction]===true;
};
