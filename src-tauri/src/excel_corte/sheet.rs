use super::{
    catalog::{matches_choice, same, Catalog, Choice},
    package::{escape, letters, parse, value, Book, Rows, NS},
    styles,
};
use serde::{Deserialize, Serialize};
use std::collections::HashSet;

pub const HEADERS: [&str; 22] = [
    "Fecha de registro",
    "Lote de producción",
    "Ejecución",
    "Prioridad",
    "Catálogo",
    "Código",
    "Nombre del Producto",
    "Marca",
    "Modelo",
    "Estampado",
    "Color",
    "Talla",
    "Previstas del lote (u.)",
    "Cortadas del lote (u.)",
    "Estado del corte",
    "Stock actual de tienda (u.)",
    "Vinculación",
    "ID del detalle",
    "Observaciones",
    "Coincidencias",
    "Posición en catálogo",
    "Referencia del catálogo",
];
#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct Record {
    pub uid: String,
    pub lot: String,
    pub execution: i64,
    pub priority: i64,
    pub choice: Choice,
    pub planned: i64,
    pub cut: Option<i64>,
    pub date: f64,
    #[serde(default)]
    pub notes: String,
}
fn integer(rows: &Rows, r: u32, c: usize) -> Result<i64, String> {
    rows.get(&r)
        .and_then(|r| r.get(&c))
        .and_then(|c| c.number)
        .filter(|n| *n >= 0.0 && n.fract() == 0.0 && *n <= 9_007_199_254_740_991.0)
        .map(|n| n as i64)
        .ok_or_else(|| format!("Corte: cantidad no válida en {}{r}.", letters(c)))
}
pub fn read_records(rows: &Rows) -> Result<Vec<Record>, String> {
    let columns = if value(rows, 1, 21) == "3" {
        HEADERS.len()
    } else {
        21
    };
    for (&r, cells) in rows.range(..5) {
        for (&c, cell) in cells {
            if !cell.text.is_empty()
                && ![
                    (1, 1),
                    (1, 20),
                    (1, 21),
                    (2, 1),
                    (3, 1),
                    (3, 2),
                    (3, 4),
                    (3, 6),
                    (3, 8),
                ]
                .contains(&(r, c))
            {
                return Err("Hay datos fuera de la tabla gestionada de Corte. Se conserva el archivo; usa Observaciones para las notas de cada registro.".into());
            }
        }
    }
    for (i, h) in HEADERS.iter().enumerate() {
        if i >= columns {
            if !value(rows, 5, i + 1).is_empty() {
                return Err(
                    "Hay columnas ajenas a Corte. Se conserva el archivo sin modificarlo.".into(),
                );
            }
            continue;
        }
        if value(rows, 5, i + 1) != *h && !(i == 20 && value(rows, 5, i + 1) == "Stock numérico") {
            return Err(format!(
                "La columna {} de Corte fue cambiada. Se conserva el archivo sin modificarlo.",
                i + 1
            ));
        }
    }
    let mut records = vec![];
    let mut ids = HashSet::new();
    for (&r, cells) in rows.range(6..) {
        if cells
            .values()
            .all(|c| c.text.is_empty() && c.formula.is_none())
        {
            continue;
        }
        if cells
            .iter()
            .any(|(i, c)| *i > columns && (!c.text.is_empty() || c.formula.is_some()))
        {
            return Err("Corte contiene columnas adicionales con datos. Se conserva el archivo; revisa su estructura.".into());
        }
        let uid = value(rows, r, 18);
        if uid.is_empty() || !ids.insert(uid.clone()) {
            return Err(format!(
                "Corte tiene un identificador vacío o repetido en la fila {r}."
            ));
        }
        let priority = match value(rows, r, 4).as_str() {
            "Principal" => 1,
            "Rescate" => 2,
            _ => return Err(format!("Prioridad no válida en Corte!D{r}.")),
        };
        let state = value(rows, r, 15);
        let cut = match state.as_str() {
            "Confirmado" => Some(integer(rows, r, 14)?),
            "Pendiente" => {
                if !value(rows, r, 14).is_empty() {
                    return Err(format!(
                        "Un corte pendiente contiene unidades confirmadas en N{r}."
                    ));
                }
                None
            }
            _ => return Err(format!("Estado no válido en Corte!O{r}.")),
        };
        records.push(Record {
            uid,
            lot: value(rows, r, 2),
            execution: integer(rows, r, 3)?,
            priority,
            choice: Choice {
                sheet: value(rows, r, 5),
                fields: (6..=12).map(|c| value(rows, r, c)).collect(),
                reference: Some(value(rows, r, 22)).filter(|s| !s.is_empty()),
            },
            planned: integer(rows, r, 13)?,
            cut,
            date: cells
                .get(&1)
                .and_then(|c| c.number)
                .ok_or("La fecha de Corte debe ser una fecha numérica de Excel.")?,
            notes: value(rows, r, 19),
        });
    }
    Ok(records)
}
pub fn upsert(mut existing: Vec<Record>, incoming: &[Record]) -> Result<Vec<Record>, String> {
    for next in incoming {
        if let Some(old) = existing.iter_mut().find(|r| r.uid == next.uid) {
            if old.lot != next.lot
                || old.execution != next.execution
                || old.priority != next.priority
                || old.choice.sheet != next.choice.sheet
                || !same(&old.choice.fields, &next.choice.fields)
                || old
                    .choice
                    .reference
                    .as_ref()
                    .is_some_and(|r| Some(r) != next.choice.reference.as_ref())
                || old.planned != next.planned
                || old.cut.is_some_and(|n| Some(n) != next.cut)
            {
                return Err("Este detalle ya está registrado con otros datos o fue editado en Excel. No se duplicó ni sobrescribió; revisa el lote y la variante.".into());
            }
            old.cut = next.cut;
            old.choice.reference = next.choice.reference.clone();
        } else {
            existing.push(next.clone());
        }
    }
    Ok(existing)
}
fn text_cell(reference: &str, text: &str, style: usize) -> String {
    format!("<c r=\"{reference}\" s=\"{style}\" t=\"inlineStr\"><is><t xml:space=\"preserve\">{}</t></is></c>",escape(text))
}
fn number_cell(reference: &str, number: Option<f64>, style: usize) -> String {
    number
        .map(|n| format!("<c r=\"{reference}\" s=\"{style}\"><v>{n}</v></c>"))
        .unwrap_or_else(|| format!("<c r=\"{reference}\" s=\"{style}\"/>"))
}
fn formula_cell(
    reference: &str,
    formula: &str,
    cached: &str,
    numeric: bool,
    style: usize,
) -> String {
    format!(
        "<c r=\"{reference}\" s=\"{style}\"{}><f>{}</f><v>{}</v></c>",
        if numeric { "" } else { " t=\"str\"" },
        escape(formula),
        escape(cached)
    )
}
fn matches(cat: &Catalog, record: &Record) -> Vec<usize> {
    cat.variants
        .iter()
        .enumerate()
        .filter(|(_, v)| matches_choice(v, &record.choice))
        .map(|(i, _)| i)
        .collect()
}
fn criteria(cat: &Catalog, row: usize, choice: &Choice) -> String {
    let source = format!("'{}'", cat.sheet.replace('\'', "''"));
    if let (Some(column), Some(_)) = (cat.reference_column, &choice.reference) {
        return format!(
            "--(({source}!${}${}:${}${}&\"\")=($V{row}&\"\"))",
            letters(column),
            cat.first_row,
            letters(column),
            cat.last_row.max(cat.first_row)
        );
    }
    cat.columns[..7]
        .iter()
        .enumerate()
        .map(|(i, c)| {
            format!(
                "--(({source}!${}${}:${}${}&\"\")=(${}{}&\"\"))",
                letters(*c),
                cat.first_row,
                letters(*c),
                cat.last_row.max(cat.first_row),
                letters(i + 6),
                row
            )
        })
        .collect::<Vec<_>>()
        .join(",")
}
pub fn render(
    book: &mut Book,
    catalogs: &[Catalog],
    records: &[Record],
    active_lot: &str,
) -> Result<(), String> {
    let styles = styles::prepare(book)?;
    let end = (records.len() + 5).max(6);
    let mut data = String::new();
    data.push_str(&format!(
        "<row r=\"1\" ht=\"30\" customHeight=\"1\">{}{}{}</row>",
        text_cell("A1", "Corte", styles.title),
        text_cell("T1", "DOLIOP_CORTE_V1", styles.text),
        text_cell("U1", "3", styles.text)
    ));
    data.push_str(&format!("<row r=\"2\" ht=\"24\" customHeight=\"1\">{}</row>",text_cell("A2","Cortadas: unidades confirmadas del lote. Stock de tienda: consulta del catálogo de este archivo; no aumenta al registrar el corte.",styles.note)));
    let total = records
        .iter()
        .filter(|r| super::catalog::normalize(&r.lot) == super::catalog::normalize(active_lot))
        .filter_map(|r| r.cut)
        .sum::<i64>();
    let lot_criterion =
        "\"=\"&SUBSTITUTE(SUBSTITUTE(SUBSTITUTE(B3,\"~\",\"~~\"),\"*\",\"~*\"),\"?\",\"~?\")";
    data.push_str(&format!(
        "<row r=\"3\">{}{}{}{}{}</row>",
        text_cell("A3", "Lote a revisar", styles.text),
        text_cell("B3", active_lot, styles.text),
        text_cell("D3", "Total cortadas (u.)", styles.text),
        formula_cell(
            "F3",
            &format!("SUMIFS(N6:N{end},B6:B{end},{lot_criterion},O6:O{end},\"Confirmado\")"),
            &total.to_string(),
            true,
            styles.integer
        ),
        text_cell(
            "H3",
            "El stock de tienda no se suma entre filas.",
            styles.note
        )
    ));
    data.push_str("<row r=\"5\" ht=\"44\" customHeight=\"1\">");
    for (i, h) in HEADERS.iter().enumerate() {
        data.push_str(&text_cell(
            &format!("{}5", letters(i + 1)),
            h,
            styles.header,
        ));
    }
    data.push_str("</row>");
    if records.is_empty() {
        data.push_str(&format!(
            "<row r=\"6\">{}{}{}</row>",
            number_cell("A6", None, styles.date),
            text_cell("B6", "", styles.text),
            number_cell("M6", None, styles.integer)
        ));
    }
    for (index, r) in records.iter().enumerate() {
        let row = index + 6;
        data.push_str(&format!("<row r=\"{row}\" ht=\"30\" customHeight=\"1\">"));
        data.push_str(&number_cell(&format!("A{row}"), Some(r.date), styles.date));
        data.push_str(&text_cell(&format!("B{row}"), &r.lot, styles.text));
        data.push_str(&number_cell(
            &format!("C{row}"),
            Some(r.execution as f64),
            styles.integer,
        ));
        data.push_str(&text_cell(
            &format!("D{row}"),
            if r.priority == 1 {
                "Principal"
            } else {
                "Rescate"
            },
            styles.text,
        ));
        data.push_str(&text_cell(&format!("E{row}"), &r.choice.sheet, styles.text));
        for (i, field) in r.choice.fields.iter().enumerate() {
            data.push_str(&text_cell(
                &format!("{}{row}", letters(i + 6)),
                field,
                styles.text,
            ));
        }
        data.push_str(&number_cell(
            &format!("M{row}"),
            Some(r.planned as f64),
            styles.integer,
        ));
        data.push_str(&number_cell(
            &format!("N{row}"),
            r.cut.map(|n| n as f64),
            styles.integer,
        ));
        data.push_str(&text_cell(
            &format!("O{row}"),
            if r.cut.is_some() {
                "Confirmado"
            } else {
                "Pendiente"
            },
            styles.text,
        ));
        let cat = catalogs.iter().find(|c| c.sheet == r.choice.sheet);
        let found = cat.map(|c| matches(c, r)).unwrap_or_default();
        let stock = cat.and_then(|c| {
            found
                .first()
                .filter(|_| found.len() == 1)
                .and_then(|i| c.variants[*i].stock)
        });
        let link = if found.is_empty() {
            "Variante no registrada"
        } else if found.len() > 1 {
            "Variante duplicada"
        } else if stock.is_none() {
            "Stock no registrado"
        } else {
            "Vinculada"
        };
        if let Some(cat) = cat {
            let criteria = if r.choice.reference.is_some() && cat.reference_column.is_none() {
                "0".into()
            } else {
                criteria(cat, row, &r.choice)
            };
            let count_formula = format!("SUMPRODUCT({criteria})");
            let has_stock = cat.columns[7] > 0;
            let range = format!(
                "'{}'!${}${}:${}${}",
                cat.sheet.replace('\'', "''"),
                letters(cat.columns[7].max(1)),
                cat.first_row,
                letters(cat.columns[7].max(1)),
                cat.last_row.max(cat.first_row)
            );
            let code_range = format!(
                "'{}'!${}${}:${}${}",
                cat.sheet.replace('\'', "''"),
                letters(cat.columns[0]),
                cat.first_row,
                letters(cat.columns[0]),
                cat.last_row.max(cat.first_row)
            );
            let position = format!(
                "IF(T{row}=1,SUMPRODUCT({criteria},ROW({code_range})-{}+1),0)",
                cat.first_row
            );
            let lookup = format!("INDEX({range},U{row})");
            let stock_formula = if has_stock {
                format!("IF(T{row}<>1,IF(T{row}=0,\"Variante no registrada\",\"Variante duplicada\"),IF(OR(ISBLANK({lookup}),NOT(ISNUMBER({lookup}))),\"Stock no registrado\",IF(AND({lookup}>=0,MOD({lookup},1)=0),{lookup},\"Stock no registrado\")))")
            } else {
                "\"Stock no registrado\"".into()
            };
            data.push_str(&formula_cell(
                &format!("P{row}"),
                &stock_formula,
                &stock.map(|n| n.to_string()).unwrap_or_else(|| link.into()),
                stock.is_some(),
                styles.integer,
            ));
            data.push_str(&formula_cell(&format!("Q{row}"),&format!("IF(T{row}=0,\"Variante no registrada\",IF(T{row}>1,\"Variante duplicada\",IF(ISNUMBER(P{row}),\"Vinculada\",\"Stock no registrado\")))"),link,false,styles.text));
            data.push_str(&text_cell(&format!("R{row}"), &r.uid, styles.text));
            data.push_str(&text_cell(&format!("S{row}"), &r.notes, styles.text));
            let row_index = if found.len() == 1 {
                cat.variants[found[0]].row - cat.first_row + 1
            } else {
                0
            };
            data.push_str(&formula_cell(
                &format!("T{row}"),
                &count_formula,
                &found.len().to_string(),
                true,
                styles.integer,
            ));
            data.push_str(&formula_cell(
                &format!("U{row}"),
                &position,
                &row_index.to_string(),
                true,
                styles.integer,
            ));
        } else {
            for (c, v) in [("P", link), ("Q", link), ("R", &r.uid), ("S", &r.notes)] {
                data.push_str(&text_cell(&format!("{c}{row}"), v, styles.text));
            }
        }
        data.push_str(&text_cell(
            &format!("V{row}"),
            r.choice.reference.as_deref().unwrap_or(""),
            styles.text,
        ));
        data.push_str("</row>");
    }
    let cols = [
        (1, 1, 19, false),
        (2, 2, 23, false),
        (3, 4, 13, false),
        (5, 5, 28, false),
        (6, 6, 13, false),
        (7, 7, 29, false),
        (8, 9, 19, false),
        (10, 10, 30, false),
        (11, 12, 16, false),
        (13, 16, 19, false),
        (17, 17, 24, false),
        (18, 18, 48, true),
        (19, 19, 30, false),
        (20, 21, 17, true),
        (22, 22, 28, false),
    ]
    .iter()
    .map(|(min, max, width, hide)| {
        format!(
            "<col min=\"{min}\" max=\"{max}\" width=\"{width}\" customWidth=\"1\"{} />",
            if *hide {
                " hidden=\"1\" outlineLevel=\"1\""
            } else {
                ""
            }
        )
    })
    .collect::<String>();
    let path = book.add_corte()?;
    let table_parts = super::tables::attach(book, &path, end)?;
    let last_column = letters(HEADERS.len());
    let xml=format!("<?xml version=\"1.0\" encoding=\"UTF-8\"?><worksheet xmlns=\"{NS}\"><dimension ref=\"A1:{last_column}{end}\"/><sheetViews><sheetView workbookViewId=\"0\" showGridLines=\"0\"><pane xSplit=\"2\" ySplit=\"5\" topLeftCell=\"C6\" activePane=\"bottomRight\" state=\"frozen\"/></sheetView></sheetViews><sheetFormatPr defaultRowHeight=\"24\"/><cols>{cols}</cols><sheetData>{data}</sheetData><mergeCells count=\"1\"><mergeCell ref=\"A2:Q2\"/></mergeCells><pageMargins left=\"0.3\" right=\"0.3\" top=\"0.5\" bottom=\"0.5\" header=\"0.2\" footer=\"0.2\"/>{table_parts}</worksheet>");
    book.parts.insert(path, xml.into_bytes());
    let wb = book.xml("xl/workbook.xml")?;
    let doc = parse(&wb)?;
    let replacement="<calcPr xmlns=\"http://schemas.openxmlformats.org/spreadsheetml/2006/main\" calcMode=\"auto\" fullCalcOnLoad=\"1\" forceFullCalc=\"1\"/>";
    let wb = if let Some(n) = doc.descendants().find(|n| n.has_tag_name("calcPr")) {
        format!(
            "{}{}{}",
            &wb[..n.range().start],
            replacement,
            &wb[n.range().end..]
        )
    } else {
        super::package::insert_children(&wb, "workbook", replacement, 0)?
    };
    book.parts.insert("xl/workbook.xml".into(), wb.into_bytes());
    Ok(())
}
