import re,time,shutil,os
s=open('/home/user/t/index.html').read()
v=time.strftime('%Y%m%d%H%M%S')
head='''<script>window.KL_SYNC=1</script>
<link rel="manifest" href="manifest.webmanifest">
<link rel="apple-touch-icon" href="apple-touch-icon.png">
<link rel="icon" type="image/png" href="icon-192.png">
<meta name="theme-color" content="#7d1642">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-title" content="Kitchen list">
<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">
<meta name="robots" content="noindex">
'''
assert s.count('<title>')==1
s=s.replace('<title>',head+'<title>',1)
edge='''<style id="edge">
/* iPhone home-screen app: fill the whole screen, and keep controls clear of the status bar and home bar */
:root{--st:env(safe-area-inset-top,0px);--sb:env(safe-area-inset-bottom,0px)}
html{background:var(--beet)}
@supports (-webkit-touch-callout:none){@media (display-mode:standalone){html,body{height:100vh}}}
header{padding-top:calc(8px + var(--st))}
.w{padding-inline:max(16px,env(safe-area-inset-left,0px)) max(16px,env(safe-area-inset-right,0px))}
#toast{bottom:calc(100px + var(--sb))}body.hasbar #toast{bottom:calc(160px + var(--sb))}
@media(max-width:619.98px){dialog{padding-bottom:max(20px,var(--sb));max-height:min(90%,calc(100% - var(--st) - 12px))}
.foot{bottom:calc(-1*max(20px,var(--sb)));margin-bottom:calc(-1*max(20px,var(--sb)));padding-bottom:max(20px,var(--sb))}}
</style>
'''
assert s.count('content="width=device-width,initial-scale=1"')==1
s=s.replace('content="width=device-width,initial-scale=1"','content="width=device-width,initial-scale=1,viewport-fit=cover"')
tail=edge+f'''<script type="module" src="sync.js?v={v}"></script>
<script>if('serviceWorker' in navigator)navigator.serviceWorker.register('sw.js')</script>
'''
i=s.rindex('</body>') if '</body>' in s else len(s)
s=s[:i]+tail+s[i:]
s=re.sub(r'<meta name="claude:[^>]*>\n?','',s)
open('site/index.html','w').write(s)
shutil.copy('dist/sync.js','site/sync.js')
sw=open('sw.tmpl.js').read().replace('__V__',v)
open('site/sw.js','w').write(sw)
open('site/.nojekyll','w').write('')
print('built',v,len(s))
