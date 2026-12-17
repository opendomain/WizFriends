// Stable lesson hashes; browser history entries are created only for explicit navigation.
export const stepIndex = (steps, hash) => steps.findIndex(s=>s.id===hash.replace(/^#/,''));
export const writeRoute = (id, replace=false) => {
 const hash='#'+id;if(location.hash===hash)return;
 history[replace?'replaceState':'pushState'](null,'',hash);
};
