// The physical harmonic contract also applies with the optional R16 search enabled.
process.env.DOLIOP_R16='1';
process.env.DOLIOP_QA_OUTPUT=process.env.DOLIOP_QA_OUTPUT||'output/verification/r16/geometry';
require('./harmonic-browser.cjs');
