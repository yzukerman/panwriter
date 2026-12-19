const { cpSync } = require('node:fs');

cpSync('node_modules/pagedjs/dist/paged.polyfill.js', 'public/paged.polyfill.js');
cpSync('node_modules/katex/dist', 'public/katex', { recursive: true });
cpSync('node_modules/markdown-it-texmath/css/texmath.css', 'public/katex/texmath.css');
