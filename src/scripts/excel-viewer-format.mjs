export function columnName(value){let out='';for(let n=value;n>0;n=Math.floor((n-1)/26))out=String.fromCharCode(65+(n-1)%26)+out;return out;}
export function cellAddress(value){const m=String(value).trim().match(/^\$?([a-z]+)\$?([1-9]\d*)$/i);if(!m)return null;return{column:[...m[1].toUpperCase()].reduce((n,c)=>n*26+c.charCodeAt(0)-64,0),row:Number(m[2])};}
export function displayValue(cell,date1904=false){
  if(cell.number==null)return cell.text;
  const n=cell.number,format=(cell.style.format||'').split(';')[n<0?1:0]||(cell.style.format||'');
  const pattern=format.replace(/"[^"]*"|\\.|\[[^\]]*\]/g,'');
  if(/[dyh]/i.test(pattern)){
    const days=n+(date1904?1462:0)+(n<60&&!date1904?1:0),date=new Date(Date.UTC(1899,11,30)+Math.round(days*86400000));
    if(!Number.isFinite(date.getTime()))return cell.text;
    const withDate=/[dy]/i.test(pattern),withTime=/h|s/i.test(pattern);
    return [withDate?date.toLocaleDateString('es-PE',{timeZone:'UTC'}):'',withTime?date.toLocaleTimeString('es-PE',{timeZone:'UTC',hour:'2-digit',minute:'2-digit',...(pattern.includes('s')?{second:'2-digit'}:{})}):''].filter(Boolean).join(' ');
  }
  if(!format||format==='General'||format==='@')return String(n);
  const decimals=(pattern.match(/\.([0#]+)/)?.[1]||'').length,percent=pattern.includes('%');
  let value=new Intl.NumberFormat('es-PE',{minimumFractionDigits:Math.min(decimals,12),maximumFractionDigits:Math.min(decimals,12),useGrouping:pattern.includes(',')}).format(Math.abs(n)*(percent?100:1));
  const currency=format.match(/"([^"\d]+)"/)?.[1]||(pattern.includes('$')?'$':'');
  value=currency+value+(percent?'%':'');return n<0?(pattern.includes('(')?'('+value+')':'−'+value):value;
}
