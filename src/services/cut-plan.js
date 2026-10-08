import { getDb, NestingResultService } from './db.js';
import { linkedCutPlan, selectedCutPlan } from '../scripts/cut-plan.mjs';

export const CutPlanService={
  rolls:()=>NestingResultService.getRollosParaPlan(),
  link(data,bindings){return NestingResultService.guardarEjecucionCompleta(linkedCutPlan(data,bindings));},
  async linkSelected(data){
    const db=await getDb();
    const saved=await db.select('SELECT idEjecucion,plan_json FROM Ejecucion WHERE plan_uid=$1 AND activo=1',[data.uid]);
    if(saved[0]?.plan_json)return {id:saved[0].idEjecucion};
    return NestingResultService.guardarEjecucionCompleta(selectedCutPlan(data,await this.rolls()));
  }
};
