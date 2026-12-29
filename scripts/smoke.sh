#!/usr/bin/env bash
# UTILITYX API smoke test. Run against a running server:
#   BASE=http://127.0.0.1:3000 bash scripts/smoke.sh
# Needs: curl, node, and sample files in $TMP (it creates them with pdf-lib/sharp/ffmpeg if missing).
set -u
B=${BASE:-http://127.0.0.1:3000}
T=${TMPDIR:-/tmp}
J=$T/ux-cookies.txt; A=$T/ux-admin-cookies.txt
rm -f "$J" "$A" "$T"/smoke-out-*.json
TS=$(date +%s)
EMAIL="smoke-$TS@example.com"
export B T EMAIL

summ() { node -e "let s='';process.stdin.on('data',d=>s+=d).on('end',()=>{try{const j=JSON.parse(s);const d=j.data||{};const info={ok:j.success,err:j.error||undefined};if(d.filename)info.file=d.filename;if(d.size!==undefined)info.size=d.size;if(d.meta)info.meta=Object.keys(d.meta).slice(0,5).reduce((a,k)=>{a[k]=d.meta[k];return a},{});if(d.note)info.note=String(d.note).slice(0,90);if(d.downloadUrl)info.dl=true;if(d.table)info.rows=d.table.rows.length;if(d.verificationUrl)info.verify=true;if(d.reply)info.reply=true;if(d.translatedText)info.translated=d.translatedText.slice(0,50);if(d.slides!==undefined)info.slides=d.slides;if(d.receivedBytes)info.receivedBytes=d.receivedBytes;if(d.user)info.user=d.user.email+'/'+d.user.role+(d.user.emailVerified?'/verified':'');if(d.stats)info.stats=Object.keys(d.stats);if(d.tools)info.tools=d.tools.length;if(d.favorites)info.favs=d.favorites.length;if(d.history)info.hist=d.history.length;if(d.results)info.results=d.results.length;if(d.tickets)info.tickets=d.tickets.length;if(d.settings)info.settings=Object.keys(d.settings);console.log(JSON.stringify(info))}catch(e){console.log('RAW:',s.slice(0,200))}})"; }

echo "== signup"
SIGNUP=$(curl -s -c "$J" -H 'Content-Type: application/json' -H "Origin: $B" -d "{\"name\":\"Smoke Tester\",\"email\":\"$EMAIL\",\"password\":\"SmokePass123!\"}" "$B/api/v1/auth/signup")
echo "$SIGNUP" | summ
VURL=$(node -e "const j=JSON.parse(process.argv[1]);console.log((j.data&&j.data.verificationUrl)||'')" "$SIGNUP")
TOKEN=${VURL##*token=}
echo "== verify"
curl -s -b "$J" -H 'Content-Type: application/json' -H "Origin: $B" -d "{\"token\":\"$TOKEN\"}" "$B/api/v1/auth/verify-email" | summ
echo "== me"
curl -s -b "$J" "$B/api/v1/auth/me" | summ

echo "== process: pdf-merge"
curl -s -b "$J" -H "Origin: $B" -F tool=pdf-merge -F 'options={"order":"1,2"}' -F "files=@$T/smoke-a.pdf" -F "files=@$T/smoke-b.pdf" "$B/api/v1/process" | tee "$T/smoke-out-merge.json" | summ
DL=$(node -e "const j=require(process.argv[1]);console.log(j.data?j.data.downloadUrl:'')" "$T/smoke-out-merge.json")
if [ -n "$DL" ]; then curl -s -o "$T/smoke-dl.pdf" -w 'download http=%{http_code} bytes=%{size_download} type=%{content_type}\n' "$B$DL"; fi
echo "== process: pdf-compress"
curl -s -b "$J" -H "Origin: $B" -F tool=pdf-compress -F 'options={}' -F "files=@$T/smoke-a.pdf" "$B/api/v1/process" | summ
echo "== process: pdf-protect"
curl -s -b "$J" -H "Origin: $B" -F tool=pdf-protect -F 'options={"password":"secret123","ownerPassword":"owner123"}' -F "files=@$T/smoke-a.pdf" "$B/api/v1/process" | tee "$T/smoke-out-protect.json" | summ
PDL=$(node -e "const j=require(process.argv[1]);console.log(j.data?j.data.downloadUrl:'')" "$T/smoke-out-protect.json")
if [ -n "$PDL" ]; then curl -s -o "$T/smoke-protected.pdf" "$B$PDL"; fi
echo "== process: pdf-unlock"
curl -s -b "$J" -H "Origin: $B" -F tool=pdf-unlock -F 'options={"password":"secret123"}' -F "files=@$T/smoke-protected.pdf" "$B/api/v1/process" | summ
echo "== process: pdf-rotate"
curl -s -b "$J" -H "Origin: $B" -F tool=pdf-rotate -F 'options={"angle":"90"}' -F "files=@$T/smoke-a.pdf" "$B/api/v1/process" | summ
echo "== process: pdf-to-text"
curl -s -b "$J" -H "Origin: $B" -F tool=pdf-to-text -F 'options={}' -F "files=@$T/smoke-a.pdf" "$B/api/v1/process" | summ
echo "== process: pdf-to-jpg"
curl -s -b "$J" -H "Origin: $B" -F tool=pdf-to-jpg -F 'options={}' -F "files=@$T/smoke-a.pdf" "$B/api/v1/process" | summ
echo "== process: pdf-split"
curl -s -b "$J" -H "Origin: $B" -F tool=pdf-split -F 'options={"pages":"1"}' -F "files=@$T/smoke-a.pdf" "$B/api/v1/process" | summ
echo "== process: jpg-to-pdf"
curl -s -b "$J" -H "Origin: $B" -F tool=jpg-to-pdf -F 'options={}' -F "files=@$T/smoke.png" "$B/api/v1/process" | summ
echo "== process: zip-creator"
curl -s -b "$J" -H "Origin: $B" -F tool=zip-creator -F 'options={}' -F "files=@$T/smoke-a.pdf" -F "files=@$T/smoke.png" "$B/api/v1/process" | tee "$T/smoke-out-zip.json" | summ
ZDL=$(node -e "const j=require(process.argv[1]);console.log(j.data?j.data.downloadUrl:'')" "$T/smoke-out-zip.json")
if [ -n "$ZDL" ]; then curl -s -o "$T/smoke-archive.zip" "$B$ZDL"; fi
echo "== process: zip-extractor"
curl -s -b "$J" -H "Origin: $B" -F tool=zip-extractor -F 'options={}' -F "files=@$T/smoke-archive.zip" "$B/api/v1/process" | summ
echo "== process: csv-to-excel"
curl -s -b "$J" -H "Origin: $B" -F tool=csv-to-excel -F 'options={}' -F "files=@$T/smoke.csv" "$B/api/v1/process" | tee "$T/smoke-out-xlsx.json" | summ
XDL=$(node -e "const j=require(process.argv[1]);console.log(j.data?j.data.downloadUrl:'')" "$T/smoke-out-xlsx.json")
if [ -n "$XDL" ]; then curl -s -o "$T/smoke.xlsx" "$B$XDL"; fi
echo "== process: excel-to-csv"
curl -s -b "$J" -H "Origin: $B" -F tool=excel-to-csv -F 'options={}' -F "files=@$T/smoke.xlsx" "$B/api/v1/process" | summ
echo "== process: audio-converter"
curl -s -b "$J" -H "Origin: $B" -F tool=audio-converter -F 'options={"format":"wav"}' -F "files=@$T/smoke.mp3" "$B/api/v1/process" | summ
echo "== process: audio-cutter"
curl -s -b "$J" -H "Origin: $B" -F tool=audio-cutter -F 'options={"start":"0","end":"0.5"}' -F "files=@$T/smoke.mp3" "$B/api/v1/process" | summ
echo "== process: video-compress"
curl -s -b "$J" -H "Origin: $B" -F tool=video-compress -F 'options={"quality":"medium"}' -F "files=@$T/smoke.mp4" "$B/api/v1/process" | summ
echo "== process: video-to-mp3"
curl -s -b "$J" -H "Origin: $B" -F tool=video-to-mp3 -F 'options={}' -F "files=@$T/smoke.mp4" "$B/api/v1/process" | summ
echo "== process: video-to-gif"
curl -s -b "$J" -H "Origin: $B" -F tool=video-to-gif -F 'options={}' -F "files=@$T/smoke.mp4" "$B/api/v1/process" | summ
echo "== process: ai-presentation-maker"
curl -s -b "$J" -H "Origin: $B" -H 'Content-Type: application/json' -d '{"tool":"ai-presentation-maker","options":{"topic":"Solar Energy","audience":"students","slideCount":"5","keyPoints":"Why solar\nHow panels work\nCosts"}}' "$B/api/v1/process" | summ
echo "== ai/chat (expected 503)"
curl -s -b "$J" -H "Origin: $B" -H 'Content-Type: application/json' -d '{"messages":[{"role":"user","content":"Hello"}]}' "$B/api/v1/ai/chat" | summ
echo "== ai/translate (external MyMemory)"
curl -s -m 25 -b "$J" -H "Origin: $B" -H 'Content-Type: application/json' -d '{"text":"Good morning, how are you?","source":"en","target":"es"}' "$B/api/v1/ai/translate" | summ
echo "== dev/minify"
curl -s -b "$J" -H "Origin: $B" -H 'Content-Type: application/json' -d '{"type":"css","code":"body { color : red ; margin : 0px 0px 0px 0px ; }"}' "$B/api/v1/dev/minify" | summ
echo "== speedtest download (1MB)"
curl -s -b "$J" -o /dev/null -w 'http=%{http_code} bytes=%{size_download}\n' "$B/api/v1/speedtest/download?mb=1"
echo "== favorites"
curl -s -b "$J" -H "Origin: $B" -H 'Content-Type: application/json' -d '{"toolId":"pdf-merge"}' "$B/api/v1/favorites" | summ
curl -s -b "$J" "$B/api/v1/favorites" | summ
echo "== results"
curl -s -b "$J" -H "Origin: $B" -H 'Content-Type: application/json' -d '{"toolId":"notes","title":"Smoke note","content":"# Hello"}' "$B/api/v1/results" | summ
curl -s -b "$J" "$B/api/v1/results" | summ
echo "== history"
curl -s -b "$J" -H "Origin: $B" -H 'Content-Type: application/json' -d '{"toolId":"pdf-merge","summary":"Smoke merge","status":"success","durationMs":120}' "$B/api/v1/history" | summ
curl -s -b "$J" "$B/api/v1/history" | summ
echo "== feedback + tickets + notifications"
curl -s -b "$J" -H "Origin: $B" -H 'Content-Type: application/json' -d '{"toolId":"pdf-merge","rating":5,"message":"Worked great"}' "$B/api/v1/feedback" | summ
curl -s -b "$J" -H "Origin: $B" -H 'Content-Type: application/json' -d '{"subject":"Smoke test ticket","message":"This is a smoke test ticket message.","priority":"normal"}' "$B/api/v1/tickets" | summ
curl -s -b "$J" "$B/api/v1/notifications" | summ
echo "== guest blocked"
curl -s -o /dev/null -w 'favorites guest http=%{http_code}\n' "$B/api/v1/favorites"
curl -s -o /dev/null -w 'process guest http=%{http_code}\n' -F tool=pdf-merge -F "files=@$T/smoke-a.pdf" "$B/api/v1/process"
echo "== admin login + stats + settings"
curl -s -c "$A" -H "Origin: $B" -H 'Content-Type: application/json' -d '{"email":"admin@utilityx.local","password":"ChangeThisAdminPass123!"}' "$B/api/v1/auth/login" | summ
curl -s -b "$A" "$B/api/v1/admin/stats" | node -e "let s='';process.stdin.on('data',d=>s+=d).on('end',()=>{const j=JSON.parse(s);const st=j.data.stats;console.log(JSON.stringify({ok:j.success,users:st.users.total,verified:st.users.verified,runs:st.runs.total,jobs:st.jobs.total,tools:st.tools.total,files:st.files.active,topTools:j.data.topTools.length,chartDays:j.data.charts.signups.length}))})"
curl -s -b "$A" "$B/api/v1/admin/tools" | summ
curl -s -b "$A" "$B/api/v1/admin/jobs?page=1&limit=50" | summ
curl -s -b "$A" "$B/api/v1/admin/settings" | summ
curl -s -o /dev/null -w 'admin stats as normal user http=%{http_code}\n' -b "$J" "$B/api/v1/admin/stats"
echo "== page status"
for p in / /tools /tools/pdf-merge /categories /login /signup; do curl -s -o /dev/null -w "$p http=%{http_code}\n" "$B$p"; done
for p in /dashboard /admin; do curl -s -o /dev/null -w "guest $p http=%{http_code}\n" "$B$p"; done
for p in /dashboard /dashboard/settings /dashboard/history /dashboard/saved /dashboard/support /dashboard/notifications /dashboard/favorites; do curl -s -o /dev/null -w "user $p http=%{http_code}\n" -b "$J" "$B$p"; done
for p in /admin /admin/users /admin/tools /admin/categories /admin/jobs /admin/feedback /admin/tickets /admin/files /admin/audit /admin/settings; do curl -s -o /dev/null -w "admin $p http=%{http_code}\n" -b "$A" "$B$p"; done
echo "SMOKE DONE"
