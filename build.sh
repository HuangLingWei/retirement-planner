#!/bin/sh
# 把 engine.js 併入 shell.html，產生單檔 index.html
cd "$(dirname "$0")" && python3 -c "
s=open('shell.html').read();e=open('engine.js').read().split('if(typeof module')[0]
open('index.html','w').write(s.replace('/*ENGINE*/',e))"
