import test from 'node:test';
import assert from 'node:assert/strict';
import {createProcessLog} from '../src/scripts/nesting-process-log.mjs';
test('native snapshot and out-of-order batches reconstruct the log once, in order',()=>{
  let lines=[];const log=createProcessLog(entry=>lines.push(entry.message),()=>{lines=[];});
  log.select('a');log.accept({uid:'a',start:2,entries:[{message:'rescate'}]});
  assert.deepEqual(lines,[]);
  log.accept({uid:'a',start:0,entries:[{message:'medidas'},{message:'acomodo'},{message:'rescate'}]});
  log.accept({uid:'a',start:1,entries:[{message:'acomodo'},{message:'rescate'}]});
  assert.deepEqual(lines,['medidas','acomodo','rescate']);
  log.select('b');log.accept({uid:'a',start:3,entries:[{message:'resultado anterior'}]});
  log.accept({uid:'b',start:0,entries:[{message:'nuevo pedido'}]});
  assert.deepEqual(lines,['nuevo pedido']);
});
