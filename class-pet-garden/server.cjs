// Optional compatibility server for classrooms that used the old loopback URL.
const http = require('node:http')
const fs = require('node:fs')
const path = require('node:path')
const {execFile} = require('node:child_process')
const html = fs.readFileSync(path.join(__dirname,'index.html'))
const port=8770
const url='http://127.0.0.1:'+port+'/'
const server=http.createServer((req,res)=>{
 if(req.headers.host!=='127.0.0.1:'+port || !['GET','HEAD'].includes(req.method) ||
    !['/','/index.html'].includes(req.url.split('?')[0])){
    res.writeHead(404);res.end();return
 }
 res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','X-Frame-Options':'DENY','X-Content-Type-Options':'nosniff'})
 res.end(req.method==='HEAD'?undefined:html)
})
server.on('error',e=>{
 console.error(e.code==='EADDRINUSE'?'端口 8770 已被占用，请关闭旧版服务后重试。':'启动失败，请直接打开 index.html')
 process.exitCode=1
})
server.listen(port,'127.0.0.1',()=>{
 console.log('课堂宠物园已启动，请访问 '+url+'  按 Ctrl+C 停止。')
 if(process.argv.includes('--open')){
  const win=process.platform==='win32'
  execFile(win?'rundll32.exe':process.platform==='darwin'?'open':'xdg-open',win?['url.dll,FileProtocolHandler',url]:[url],{windowsHide:true},()=>{})
 }
})
