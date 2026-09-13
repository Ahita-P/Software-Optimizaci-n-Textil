// scratch/test_user_path1.js
const fs = require('fs');
const path = require('path');
const assert = require('assert');

// Test improved parsearVerticesSvg and extraerBordesRectos on path1.svg
function parsearVerticesSvgFixed(svgPath, sampleCurves) {
  if (sampleCurves === undefined) sampleCurves = true;
  if (!svgPath || typeof svgPath !== 'string') return [];

  var vertices = [];
  var curX = 0, curY = 0;
  var startX = 0, startY = 0;

  var tokens = svgPath.match(/[a-zA-Z]|[-+]?[0-9]*\.?[0-9]+/g);
  if (!tokens) return [];

  var i = 0;
  var cmd = '';

  while (i < tokens.length) {
    var t = tokens[i];

    if (/[a-zA-Z]/.test(t)) {
      cmd = t;
      i++;

      if (cmd === 'M') {
        curX = parseFloat(tokens[i]); i++;
        curY = parseFloat(tokens[i]); i++;
        startX = curX; startY = curY;
        vertices.push({ x: curX, y: curY });
        while (i < tokens.length && /[-+0-9.]/.test(tokens[i])) {
          curX = parseFloat(tokens[i]); i++;
          curY = parseFloat(tokens[i]); i++;
          vertices.push({ x: curX, y: curY });
        }
      } else if (cmd === 'm') {
        curX += parseFloat(tokens[i]); i++;
        curY += parseFloat(tokens[i]); i++;
        startX = curX; startY = curY;
        vertices.push({ x: curX, y: curY });
        while (i < tokens.length && /[-+0-9.]/.test(tokens[i])) {
          curX += parseFloat(tokens[i]); i++;
          curY += parseFloat(tokens[i]); i++;
          vertices.push({ x: curX, y: curY });
        }
      } else if (cmd === 'L') {
        while (i < tokens.length && /[-+0-9.]/.test(tokens[i])) {
          curX = parseFloat(tokens[i]); i++;
          curY = parseFloat(tokens[i]); i++;
          vertices.push({ x: curX, y: curY });
        }
      } else if (cmd === 'l') {
        while (i < tokens.length && /[-+0-9.]/.test(tokens[i])) {
          curX += parseFloat(tokens[i]); i++;
          curY += parseFloat(tokens[i]); i++;
          vertices.push({ x: curX, y: curY });
        }
      } else if (cmd === 'H') {
        while (i < tokens.length && /[-+0-9.]/.test(tokens[i])) {
          curX = parseFloat(tokens[i]); i++;
          vertices.push({ x: curX, y: curY });
        }
      } else if (cmd === 'h') {
        while (i < tokens.length && /[-+0-9.]/.test(tokens[i])) {
          curX += parseFloat(tokens[i]); i++;
          vertices.push({ x: curX, y: curY });
        }
      } else if (cmd === 'V') {
        while (i < tokens.length && /[-+0-9.]/.test(tokens[i])) {
          curY = parseFloat(tokens[i]); i++;
          vertices.push({ x: curX, y: curY });
        }
      } else if (cmd === 'v') {
        while (i < tokens.length && /[-+0-9.]/.test(tokens[i])) {
          curY += parseFloat(tokens[i]); i++;
          vertices.push({ x: curX, y: curY });
        }
      } else if (cmd === 'Z' || cmd === 'z') {
        if (Math.abs(curX - startX) > 1e-6 || Math.abs(curY - startY) > 1e-6) {
          vertices.push({ x: startX, y: startY });
        }
        curX = startX;
        curY = startY;
      } else if (cmd === 'C' || cmd === 'c') {
        while (i < tokens.length && /[-+0-9.]/.test(tokens[i])) {
          var isRel = (cmd === 'c');
          var p0 = { x: curX, y: curY };
          var p1 = isRel ? { x: curX + parseFloat(tokens[i]), y: curY + parseFloat(tokens[i+1]) } : { x: parseFloat(tokens[i]), y: parseFloat(tokens[i+1]) }; i += 2;
          var p2 = isRel ? { x: curX + parseFloat(tokens[i]), y: curY + parseFloat(tokens[i+1]) } : { x: parseFloat(tokens[i]), y: parseFloat(tokens[i+1]) }; i += 2;
          var p3 = isRel ? { x: curX + parseFloat(tokens[i]), y: curY + parseFloat(tokens[i+1]) } : { x: parseFloat(tokens[i]), y: parseFloat(tokens[i+1]) }; i += 2;
          vertices.push(p3);
          curX = p3.x;
          curY = p3.y;
        }
      } else {
        i++;
      }
    } else {
      i++;
    }
  }

  return vertices;
}

const svgContent = fs.readFileSync('d:/Proyecto Practicas-Pre/moldes/path1.svg', 'utf8');
const dMatch = svgContent.match(/\bd="([\s\S]+?)"/);
const d = dMatch[1].replace(/\s+/g, ' ');

const vertices = parsearVerticesSvgFixed(d, false);
console.log('Fixed parsed vertices count:', vertices.length);
for (let i = 0; i < vertices.length; i++) {
  console.log(`v[${i}]: x = ${vertices[i].x.toFixed(4)}, y = ${vertices[i].y.toFixed(4)}`);
}

// Check crotch segment:
// v[5] -> v[6] -> v[7]
console.log('\nv[5]:', vertices[5]);
console.log('v[6]:', vertices[6]);
console.log('v[7]:', vertices[7]);

assert.strictEqual(vertices[5].x.toFixed(2), '114.89');
assert.strictEqual(vertices[6].x.toFixed(2), '151.84');
assert.strictEqual(vertices[7].x.toFixed(2), '188.78');
console.log('✓ BOTH halves of crotch are now successfully parsed! Total width =', (vertices[7].x - vertices[5].x).toFixed(4), 'mm');
