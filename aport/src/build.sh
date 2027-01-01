#!/bin/sh
# Сборка: npm i three@0.188.0 esbuild peerjs@1.5.5 qrcode-generator@2.0.4, затем sh build.sh → ../index.html (один файл, работает без сети)
cd "$(dirname "$0")" && npx esbuild main.js --bundle --minify --format=iife --target=es2020 --charset=utf8 --outfile=/tmp/aport.js --log-level=warning && node -e "
const fs=require('fs');let j=fs.readFileSync('/tmp/aport.js','utf8').replace(/<\/script/g,'<\\\\/script');fs.writeFileSync('../index.html',fs.readFileSync('page.html','utf8').replace('/*BUNDLE*/',()=>j));console.log('index.html',(fs.statSync('../index.html').size/1024|0)+' KB')"
