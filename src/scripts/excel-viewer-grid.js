import {node} from './excel-viewer-layout.js';
import {columnName,displayValue} from './excel-viewer-format.mjs';
export function renderGrid(host,page,book,showHidden,onSelect){
  const columns=page.columns.filter(c=>showHidden||!c.hidden),rows=page.rows.filter(r=>showHidden||!r.hidden);
  if(!rows.length){host.replaceChildren(node('p','excel-placeholder','No hay registros para esta búsqueda.'));return;}
  const table=node('table','excel-grid'),caption=node('caption','sr-only',book.sheets[book.index].name);table.append(caption);
  const colgroup=node('colgroup'),corner=node('col');corner.style.width='54px';colgroup.append(corner);
  for(const column of columns){const col=node('col');col.style.width=column.width+'px';colgroup.append(col);}table.append(colgroup);
  const head=node('thead'),top=node('tr');top.append(node('th','excel-corner',''));
  for(const column of columns){const th=node('th','',columnName(column.index));th.scope='col';top.append(th);}head.append(top);table.append(head);
  const body=node('tbody');
  for(const row of rows){
    const tr=node('tr'),th=node('th','excel-row-number',row.index);th.scope='row';tr.style.height=row.height+'px';tr.append(th);
    for(const column of columns){
      const merge=page.merges.find(m=>row.index>=m[0]&&row.index<=m[2]&&column.index>=m[1]&&column.index<=m[3]);
      if(merge&&(row.index!==merge[0]||column.index!==merge[1]))continue;
      const cell=row.cells.find(c=>c.column===column.index)||{column:column.index,text:'',style:{}};
      const td=node('td','excel-cell'),s=cell.style;td.dataset.address=columnName(column.index)+row.index;td.tabIndex=-1;
      const text=node('span','',displayValue(cell,book.date1904));td.append(text);
      if(merge){td.colSpan=columns.filter(c=>c.index>=merge[1]&&c.index<=merge[3]).length;td.rowSpan=rows.filter(r=>r.index>=merge[0]&&r.index<=merge[2]).length;}
      if(s.background)td.style.background=s.background;if(s.color)td.style.color=s.color;if(s.border)td.style.borderColor=s.border;
      if(s.font)td.style.fontFamily=s.font;if(s.size)td.style.fontSize=Math.min(40,Math.max(8,s.size))*4/3+'px';
      if(s.bold)td.style.fontWeight='700';if(s.italic)td.style.fontStyle='italic';if(s.underline)td.style.textDecoration='underline';
      td.style.textAlign=['left','center','right','justify'].includes(s.align)?s.align:cell.number==null?'left':'right';
      if(s.wrap)td.classList.add('excel-wrap');td.title=cell.formula?'='+cell.formula:cell.text;
      td.addEventListener('click',()=>onSelect(td,cell));tr.append(td);
    }body.append(tr);
  }table.append(body);host.replaceChildren(table);
}
