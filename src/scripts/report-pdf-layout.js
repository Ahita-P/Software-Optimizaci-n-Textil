export const colors={ink:[30,36,33],muted:[92,102,96],line:[218,225,220],soft:[245,247,245],green:[29,104,74],p1:[211,218,214],p2:[180,220,198],waste:[240,242,240]};
export const clean = value => String(value??'No registrado').replace(/[→↔]/g,' / ').replace(/×/g,'x').replace(/[–—−]/g,'-').replace(/\u00a0/g,' ')
  .replace(/[^\x09\x0A\x0D\x20-\x7E\u00A0-\u00FF]/g,'');

// All positions and sizes are millimetres. Source SVG geometry is never changed here.
export class ReportLayout {
  constructor(pdf){this.pdf=pdf;this.margin=16;this.width=178;this.top=32;this.bottom=277;this.y=this.top;}
  font(size=9,bold=false,color=colors.ink){const p=this.pdf;p.setFont('helvetica',bold?'bold':'normal');p.setFontSize(size);p.setTextColor(...color);}
  lines(value,width=this.width,size=9,bold=false){this.font(size,bold);return this.pdf.splitTextToSize(clean(value),width);}
  height(value,width=this.width,size=9,bold=false){return this.lines(value,width,size,bold).length*size*.41;}
  page(){this.pdf.addPage('a4','portrait');this.y=this.top;}
  reserve(h){if(this.y+h>this.bottom&&this.y>this.top)this.page();}
  text(value,{size=9,bold=false,color=colors.ink,gap=3,width=this.width,x=this.margin,maxLines}={}){
    const lines=this.lines(value,width,size,bold),line=size*.41;
    if(maxLines&&lines.length>maxLines){lines.length=maxLines;let last=lines.at(-1);while(this.pdf.getTextWidth(last+'...')>width)last=last.slice(0,-1);lines[maxLines-1]=last+'...';}
    for(const s of lines){this.reserve(line);this.font(size,bold,color);this.pdf.text(s,x,this.y+line*.78);this.y+=line;}
    this.y+=gap;
  }
  section(title,scope=''){
    this.reserve(19);this.y+=3;this.text(title,{size:13,bold:true,gap:scope?1.5:4});
    if(scope)this.text(scope,{size:8,color:colors.muted,gap:4});
  }
  note(value,{gap=2}={}){this.text(value,{size:8,color:colors.muted,gap});}
  badge(value){
    const h=this.height(value,this.width-8,8.5,true)+6;this.reserve(h+3);
    this.pdf.setFillColor(...colors.soft);this.pdf.roundedRect(this.margin,this.y,this.width,h,2,2,'F');
    const start=this.y;this.y+=3;this.text(value,{size:8.5,bold:true,color:colors.green,x:this.margin+4,width:this.width-8,gap:0});this.y=start+h+4;
  }
  rowMetrics(items){
    const gap=5,w=(this.width-gap*(items.length-1))/items.length;
    const prepared=items.map(m=>{const detail=this.lines(m.detail,w-8,8);if(detail.length>3){detail.length=3;detail[2]=detail[2].slice(0,-3)+'...';}
      return {...m,label:this.lines(m.label,w-8,8,true),value:this.lines(m.value,w-8,18,true),detail};});
    const h=Math.max(...prepared.map(m=>8+m.label.length*3.5+m.value.length*7.4+m.detail.length*3.3+5));
    this.reserve(h+4);
    prepared.forEach((m,i)=>{
      const x=this.margin+i*(w+gap),p=this.pdf;p.setFillColor(...(i===1? [235,245,239]:colors.soft));p.setDrawColor(...colors.line);p.roundedRect(x,this.y,w,h,2.5,2.5,'FD');
      let top=this.y+5;this.font(8,true,colors.muted);p.text(m.label,x+4,top+2.5,{lineHeightFactor:1.24});top+=m.label.length*3.5+2;
      this.font(18,true,i===1?colors.green:colors.ink);p.text(m.value,x+4,top+5.6,{lineHeightFactor:1.17});top+=m.value.length*7.4+3;
      this.font(8,false,colors.muted);p.text(m.detail,x+4,top+2.4,{lineHeightFactor:1.17});
    });this.y+=h+5;
  }
  table(model,proportions,{gap=5,keep=false,size=8.5,onRow}={}){
    const widths=proportions.map(n=>n*this.width),line=size*.42,pad=2.4;
    const prepare=(row,header)=>row.map((v,i)=>this.lines(v,widths[i]-pad*2,size,header));
    const header=prepare(model.headers,true),rows=model.rows.map(r=>prepare(r,false));
    const height=lines=>Math.max(...lines.map(l=>l.length))*line+pad*2;
    const headerH=height(header),heights=rows.map(height);
    this.reserve(keep?headerH+heights.reduce((n,h)=>n+h,0)+gap:headerH+(heights[0]||0));
    const draw=(lines,h,head,index,offset=0,count=Infinity)=>{
      this.pdf.setFillColor(...(head?colors.ink:index%2? [255,255,255]:colors.soft));this.pdf.rect(this.margin,this.y,this.width,h,'F');
      if(!head)onRow?.({index,y:this.y,height:h,page:this.pdf.getNumberOfPages(),widths});
      let x=this.margin;this.font(size,head||index===rows.length-1&&(model.total===true),head?[255,255,255]:colors.ink);
      lines.forEach((l,i)=>{const part=l.slice(offset,offset+count),left=i===0||model.left?.includes(i);if(part.length)this.pdf.text(part,left?x+pad:x+widths[i]-pad,this.y+pad+line*.78,{align:left?'left':'right',lineHeightFactor:line/(size*.352778)});x+=widths[i];});this.y+=h;
    };
    draw(header,headerH,true,0);
    rows.forEach((r,index)=>{
      const count=Math.max(...r.map(l=>l.length)),h=heights[index];
      if(h<=this.bottom-this.top-headerH){if(this.y+h>this.bottom){this.page();draw(header,headerH,true,0);}draw(r,h,false,index);}
      else {
        let offset=0;
        while(offset<count){let fit=Math.floor((this.bottom-this.y-pad*2)/line);if(fit<1){this.page();draw(header,headerH,true,0);fit=Math.floor((this.bottom-this.y-pad*2)/line);}
          fit=Math.min(fit,count-offset);draw(r,fit*line+pad*2,false,index,offset,fit);offset+=fit;
          if(offset<count){this.page();draw(header,headerH,true,0);}
        }
      }
    });this.y+=gap;
  }
  tableHeight(model,proportions,size=8.5){return [model.headers,...model.rows].reduce((n,row)=>n+Math.max(...row.map((v,i)=>this.lines(v,this.width*proportions[i]-4.8,size).length))*size*.42+4.8,0);}
  pairs(items){
    const w=(this.width-5)/2;
    for(let i=0;i<items.length;i+=2){
      const cells=items.slice(i,i+2).map(([label,value])=>({label:this.lines(label,w-7,7.5),value:this.lines(value,w-7,9,true)}));
      const h=Math.max(...cells.map(c=>c.label.length*3.1+c.value.length*3.7+6));this.reserve(h);
      cells.forEach((cell,j)=>{const x=this.margin+j*(w+5),p=this.pdf;p.setFillColor(...colors.soft);p.roundedRect(x,this.y,w,h-2,1.5,1.5,'F');
        this.font(7.5,false,colors.muted);p.text(cell.label,x+3.5,this.y+4.3,{lineHeightFactor:1.17});
        this.font(9,true);p.text(cell.value,x+3.5,this.y+4.3+cell.label.length*3.1+1,{lineHeightFactor:1.17});
      });this.y+=h;
    }this.y+=2;
  }
  bar(label,values,total,caption){
    this.font(8.5,true);this.pdf.text(clean(label),this.margin,this.y+3);
    this.font(8.5,false,colors.muted);this.pdf.text(clean(caption),this.margin+this.width,this.y+3,{align:'right'});this.y+=5;
    let x=this.margin;const p=this.pdf,h=4.5;
    values.forEach((v,i)=>{if(!(v>0))return;const w=Math.min(this.width-(x-this.margin),this.width*v/total);
      p.setFillColor(...[colors.p1,colors.p2,colors.waste][i]);p.rect(x,this.y,w,h,'F');
      if(i===1){p.setDrawColor(...colors.green);p.setLineWidth(.25);p.setLineDashPattern([1,.65],0);p.rect(x,this.y,w,h);p.setLineDashPattern([],0);}
      if(i===2){p.setDrawColor(170,179,173);p.setLineWidth(.15);for(let q=1;q<w;q+=2)p.line(x+q,this.y,x+Math.min(q+1,w),this.y+h);}
      x+=w;
    });this.y+=h+3.5;
  }
  legend(rescue=true,analysis=false){
    let x=this.margin;const p=this.pdf;
    [[analysis?'Piezas':'Principal',colors.p1],['Rescate',colors.p2],[analysis?'Espacio libre':'Merma',colors.waste]].forEach(([label,color],i)=>{
      if(i===1&&!rescue)return;
      p.setFillColor(...color);p.setDrawColor(...(i===1?colors.green:colors.muted));p.setLineWidth(.2);if(i===1)p.setLineDashPattern([.8,.5],0);p.rect(x,this.y,4,2.6,'FD');p.setLineDashPattern([],0);
      if(i===2){p.setLineWidth(.12);p.line(x+1,this.y,x+2,this.y+2.6);p.line(x+2.5,this.y,x+3.5,this.y+2.6);}
      this.font(7.5,false,colors.muted);p.text(label,x+6,this.y+2.4);x+=42;
    });this.y+=7;
  }
}
