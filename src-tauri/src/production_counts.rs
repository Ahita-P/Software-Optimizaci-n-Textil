//! Counts concern complete garments, summed over physical repetitions and all required fabrics.
use std::collections::BTreeMap;

#[cfg(test)]
fn validate_rescue<'a>(
    fabrics: impl Iterator<Item=&'a str>,
    templates: impl Iterator<Item=(&'a str,i64,i64)>,
    target: Option<i64>, expected: Option<i64>,
) -> Result<i64,String> {
    validate_rescue_destinations(fabrics.map(|f|vec![f]),templates,target,expected)
}
pub fn validate_rescue_destinations<'a>(
    destinations: impl Iterator<Item=Vec<&'a str>>,
    templates: impl Iterator<Item=(&'a str,i64,i64)>,
    target: Option<i64>, expected: Option<i64>,
) -> Result<i64,String> {
    let mut pools:BTreeMap<Vec<&str>,i64>=BTreeMap::new();
    let mut lookup:BTreeMap<&str,Vec<&str>>=BTreeMap::new();
    for mut ids in destinations {
        ids.sort_unstable();ids.dedup();
        if ids.is_empty() || ids.iter().any(|id|id.is_empty()) {return Err("Faltan destinos de los moldes de rescate.".into());}
        for id in &ids {
            if lookup.get(id).is_some_and(|pool|pool!=&ids) {return Err("Los destinos de los moldes de una misma tela no coinciden.".into());}
            lookup.insert(id,ids.clone());
        }
        pools.entry(ids).or_insert(0);
    }
    for (fabric,units,repeats) in templates {
        if units<0 || repeats<1 {return Err("Cantidades de rescate no válidas.".into());}
        let count=units.checked_mul(repeats).ok_or("Rescate fuera de rango.")?;
        if let Some(total)=lookup.get(fabric).and_then(|key|pools.get_mut(key)) {
            *total=total.checked_add(count).ok_or("Rescate fuera de rango.")?;
            if *total>9_007_199_254_740_991 {return Err("Rescate fuera del rango numérico seguro.".into());}
        }else if count!=0 {return Err("Hay rescate en una tela que no usa esa prenda.".into());}
    }
    let produced=pools.values().next().copied().unwrap_or(0);
    if pools.values().any(|n|*n!=produced) {return Err("Los paneles de rescate no forman prendas completas entre las telas.".into());}
    if target.is_some_and(|n|n<0||produced>n) {return Err("El rescate supera la meta global solicitada.".into());}
    if expected.is_some_and(|n|n!=produced) {return Err("El resumen de rescate no coincide con las repeticiones de corte.".into());}
    Ok(produced)
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn aligns_fabrics_and_checks_global_target() {
        let fabrics=["principal","secundaria"];
        let valid=[("principal",1,2),("principal",1,1),("secundaria",3,1)];
        assert_eq!(validate_rescue(fabrics.into_iter(),valid.into_iter(),Some(3),Some(3)).unwrap(),3);
        assert!(validate_rescue(fabrics.into_iter(),[("principal",1,8),("secundaria",8,1)].into_iter(),Some(5),None).is_err());
        assert!(validate_rescue(fabrics.into_iter(),[("principal",3,1),("secundaria",2,1)].into_iter(),None,None).is_err());
    }
    #[test]
    fn missing_fabric_is_zero_and_overflow_is_rejected() {
        assert!(validate_rescue(["principal","secundaria"].into_iter(),[("principal",1,1)].into_iter(),None,None).is_err());
        assert!(validate_rescue(["principal"].into_iter(),[("principal",i64::MAX,2)].into_iter(),None,None).is_err());
        assert!(validate_rescue(["principal"].into_iter(),[("principal",1,1)].into_iter(),None,Some(2)).is_err());
    }
    #[test]
    fn compatible_canvases_add_complete_garments_and_other_materials_still_must_match() {
        let pieces=vec![vec!["principal","secundaria"],vec!["principal","secundaria"]];
        let cuts=[("principal",2,3),("principal",1,1),("secundaria",1,2)];
        assert_eq!(validate_rescue_destinations(pieces.clone().into_iter(),cuts.into_iter(),Some(9),Some(9)).unwrap(),9);
        assert!(validate_rescue_destinations(pieces.into_iter(),cuts.into_iter(),Some(8),None).is_err());
        assert!(validate_rescue_destinations(vec![vec!["principal","secundaria"],vec!["otra"]].into_iter(),cuts.into_iter(),None,None).is_err());
        assert!(validate_rescue_destinations(vec![vec!["principal","secundaria"],vec!["principal"]].into_iter(),cuts.into_iter(),None,None).is_err());
    }
}
