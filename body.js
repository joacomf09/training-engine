export const BASE='#414751';
// Coordenadas en el lienzo original. Cada trazado se refleja en su eje.
const front={
 pecho:'M365 237 Q359 218 297 224 Q266 237 244 288 Q253 344 327 332 Q367 328 365 298Z',
 delt_ant:'M290 225 Q248 212 221 238 Q196 267 198 331 Q209 305 244 288 Q255 249 290 225Z',
 delt_lat:'M243 219 Q178 234 187 315 L196 333 Q191 244 243 219Z',
 biceps:'M241 293 Q214 303 196 339 Q166 424 202 424 Q238 422 245 329Z',
 triceps:'M188 320 Q166 339 166 392 L181 372 195 335Z',
 antebrazos:'M176 391 Q139 424 133 461 Q122 509 119 569 L150 582 Q169 538 192 512 Q211 489 215 421 L188 437Z',
 abdominales:'M366 316 Q357 334 308 339 Q281 338 271 327 Q267 373 273 405 L268 481 Q295 512 330 540 Q350 552 367 555Z',
 cuadriceps:'M270 498 Q250 532 244 590 Q208 726 252 795 L281 775 Q301 826 321 811 Q356 781 322 638 Q299 586 292 521Z',
 aductores:'M295 524 Q321 545 351 557 L365 627 Q367 687 344 753 Q341 666 314 611Z',
 gemelos:'M240 858 Q200 933 233 1008 Q218 948 247 873Z M310 880 Q338 946 301 1003 Q282 956 310 880Z'
};
const back={
 espalda:'M884 124 Q878 171 834 177 Q794 193 776 213 Q829 218 834 254 L836 307 Q854 323 881 374Z M761 282 Q804 289 830 309 Q809 331 773 321Z M769 322 Q814 333 837 306 L878 374 Q857 414 831 433 Q756 371 769 322Z',
 delt_post:'M766 270 Q793 249 811 232 Q824 236 827 245 L832 305 Q806 283 772 271Z',
 delt_lat:'M704 316 Q695 239 753 222 Q783 211 809 230 Q782 251 757 272 Q722 288 704 316Z',
 triceps:'M757 281 Q714 293 697 352 L691 397 L694 433 Q716 450 725 422 Q781 367 757 281Z',
 antebrazos:'M691 397 Q659 437 652 499 L644 578 679 586 Q688 546 716 511 Q737 486 737 424 L718 450 692 438Z',
 lumbares:'M884 369 Q842 438 830 436 L786 399 Q802 456 790 491 Q852 477 884 532Z',
 gluteos:'M884 539 Q854 470 788 503 Q771 519 781 602 Q786 650 852 629 Q882 622 884 598Z',
 isquios:'M778 563 Q733 652 748 753 L759 849 Q791 815 817 839 L827 873 Q863 796 846 638 Q780 649 778 563Z',
 aductores:'M848 636 L880 619 Q884 697 857 756Z',
 gemelos:'M759 861 Q707 954 748 1012 Q781 1001 789 973 Q803 1007 819 1014 Q855 952 819 849 Q788 817 759 861Z'
};
const shades={'#C4FF30':[1.52,1.94,.26],'#90AC44':[1.13,1.35,.49],'#59633F':[.87,.96,.68]};
let seq=0;
export function muscleMap(colors={},opts={}){
 const id='atlas'+(++seq), src=opts.src||'atlas.webp';
 const shapes=Object.entries(front).concat(Object.entries(back)).map(([m,d],i)=>{
  const axis=i<Object.keys(front).length?734:1770;
  return {m, draw:attrs=>[0,1].map(side=>`<path ${attrs} d="${d}" transform="${side?'translate('+axis+' 0) scale(-1 1)':'translate(0 0)'}"/>`).join('')};
 });
 const image=`<image id="${id}base" width="1254" height="1254" xlink:href="${src}"/>`;
 let defs=image,layers='';
 for(const [color,rgb] of Object.entries(shades)){
  const paths=shapes.filter(x=>colors[x.m]===color).map(x=>x.draw('')).join('');
  if(!paths)continue;
  const key=id+color.slice(1);
  defs+=`<clipPath id="${key}">${paths}</clipPath><filter id="${key}f" color-interpolation-filters="sRGB"><feComponentTransfer>${rgb.map((v,i)=>'<feFunc'+ 'RGB'[i]+' type="linear" slope="'+v+'"/>').join('')}</feComponentTransfer></filter>`;
  layers+=`<g clip-path="url(#${key})"><use xlink:href="#${id}base" filter="url(#${key}f)"/></g>`;
 }
 const hit=shapes.map(x=>x.draw(`data-m="${x.m}" data-a="muscleTap" data-v="${x.m}" fill="none" pointer-events="all" stroke="${opts.selected===x.m?'#fff':'none'}" stroke-width="4"`)).join('');
 return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" class="mmap" viewBox="90 0 1074 1254" role="img" aria-label="${opts.label||'Mapa muscular'}"><defs>${defs}</defs><use xlink:href="#${id}base"/>${layers}${hit}</svg>`;
}
