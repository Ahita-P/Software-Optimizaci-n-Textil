-- A legacy dashboard summary could be captured milliseconds after its complete
-- SQLite result. Retain both records, but show the complete execution once.
-- Only partial imported summaries with the same completion time and result
-- fingerprint qualify; matching product names alone never deletes history.
UPDATE Ejecucion AS legacy SET activo=0
WHERE legacy.plan_uid LIKE 'legacy-%'
 AND json_extract(legacy.registro_json,'$.requested') IS NULL
 AND json_extract(legacy.registro_json,'$.produced') IS NULL
 AND json_array_length(legacy.registro_json,'$.templates')=0
 AND EXISTS (
  SELECT 1 FROM Ejecucion canonical
  WHERE canonical.activo=1 AND canonical.idEjecucion<>legacy.idEjecucion
   AND canonical.plan_uid NOT LIKE 'legacy-%'
   AND canonical.estado_registro='COMPLETADO'
   AND json_array_length(canonical.registro_json,'$.templates')>0
   AND lower(json_extract(canonical.registro_json,'$.product'))=lower(json_extract(legacy.registro_json,'$.product'))
   AND json_extract(canonical.registro_json,'$.size')=json_extract(legacy.registro_json,'$.size')
   AND canonical.motor=legacy.motor
   AND abs(json_extract(canonical.registro_json,'$.efficiency')-json_extract(legacy.registro_json,'$.efficiency'))<0.0000000001
   AND abs(julianday(json_extract(canonical.registro_json,'$.snapshot.createdAt'))-julianday(legacy.fecha_hora))<0.1/86400.0
 );

