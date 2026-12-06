export function borrowingScale(series:{count:number}[]){
 const max=Math.max(0,...series.map(item=>item.count));
 const step=Math.max(1,Math.ceil(max/4));
 return {ceiling:step*4,ticks:[4,3,2,1,0].map(n=>n*step)};
}
