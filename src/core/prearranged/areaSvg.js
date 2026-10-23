// Green's theorem on simple original SVG contours; independent of solver polygons.
(function(root){
 function curve(x,y){let sum=0;for(let i=0;i<x.length;i++)for(let j=1;j<x.length;j++)sum+=(x[i]*j*y[j]-y[i]*j*x[j])/(i+j);return sum/2;}
 const cubic=(a,b,c,d)=>[a,3*(b-a),3*(a-2*b+c),-a+3*b-3*c+d];
 const quadratic=(a,b,c)=>[a,2*(b-a),a-2*b+c];
 function arc(x0,y0,rx,ry,rotation,large,sweep,x,y){
  rx=Math.abs(rx);ry=Math.abs(ry);if(!rx||!ry||x===x0&&y===y0)return (x0*y-y0*x)/2;
  const phi=rotation*Math.PI/180,c=Math.cos(phi),s=Math.sin(phi),dx=(x0-x)/2,dy=(y0-y)/2;
  const xp=c*dx+s*dy,yp=-s*dx+c*dy,ratio=xp*xp/(rx*rx)+yp*yp/(ry*ry);
  if(ratio>1){rx*=Math.sqrt(ratio);ry*=Math.sqrt(ratio);}
  const k=(large===sweep?-1:1)*Math.sqrt(Math.max(0,(rx*rx*ry*ry-rx*rx*yp*yp-ry*ry*xp*xp)/(rx*rx*yp*yp+ry*ry*xp*xp)));
  const cxp=k*rx*yp/ry,cyp=-k*ry*xp/rx,cx=c*cxp-s*cyp+(x0+x)/2,cy=s*cxp+c*cyp+(y0+y)/2;
  const ux=(xp-cxp)/rx,uy=(yp-cyp)/ry,vx=(-xp-cxp)/rx,vy=(-yp-cyp)/ry;
  let delta=Math.atan2(ux*vy-uy*vx,ux*vx+uy*vy);if(sweep&&delta<0)delta+=2*Math.PI;if(!sweep&&delta>0)delta-=2*Math.PI;
  return (cx*(y-y0)-cy*(x-x0)+rx*ry*delta)/2;
 }
 function signedArea(d){
  const tokens=String(d).match(/[a-df-z]|[-+]?(?:\d*\.\d+|\d+\.?\d*)(?:e[-+]?\d+)?/ig)||[];
  let i=0,op='',previous='',x=0,y=0,sx=0,sy=0,cx=0,cy=0,qx=0,qy=0,area=0;
  const number=()=>{const n=Number(tokens[i++]);if(!Number.isFinite(n))throw Error('Segmento SVG inválido');return n;};
  while(i<tokens.length){
   if(/^[a-z]$/i.test(tokens[i]))op=tokens[i++];if(!op)throw Error('Falta comando SVG');
   const command=op.toUpperCase(),relative=op!==command,ax=x,ay=y;
   const point=()=>{const a=number(),b=number();return [a+(relative?ax:0),b+(relative?ay:0)];};
   if(command==='Z'){area+=(x*sy-y*sx)/2;x=sx;y=sy;previous='Z';op='';continue;}
   if(command==='M'){area+=(x*sy-y*sx)/2;[x,y]=point();sx=x;sy=y;op=relative?'l':'L';}
   else if(command==='L'){[x,y]=point();area+=(ax*y-ay*x)/2;}
   else if(command==='H'){x=number()+(relative?ax:0);area+=(ax*y-ay*x)/2;}
   else if(command==='V'){y=number()+(relative?ay:0);area+=(ax*y-ay*x)/2;}
   else if(command==='C'||command==='S'){
    const first=command==='C'?point():['C','S'].includes(previous)?[2*ax-cx,2*ay-cy]:[ax,ay];
    const second=point(),end=point();area+=curve(cubic(ax,first[0],second[0],end[0]),cubic(ay,first[1],second[1],end[1]));
    [cx,cy]=second;[x,y]=end;
   }else if(command==='Q'||command==='T'){
    const control=command==='Q'?point():['Q','T'].includes(previous)?[2*ax-qx,2*ay-qy]:[ax,ay];
    const end=point();area+=curve(quadratic(ax,control[0],end[0]),quadratic(ay,control[1],end[1]));[qx,qy]=control;[x,y]=end;
   }else if(command==='A'){
    const rx=number(),ry=number(),angle=number(),large=number(),sweep=number(),end=point();
    area+=arc(ax,ay,rx,ry,angle,large,sweep,...end);[x,y]=end;
   }else throw Error('Comando no soportado: '+command);
   previous=command;
  }
  return area+(x*sy-y*sx)/2;
 }
 const api={signedArea,area:d=>Math.abs(signedArea(d))};root.DoliopExactSvgArea=api;if(typeof module!=='undefined')module.exports=api;
})(typeof window==='undefined'?globalThis:window);
