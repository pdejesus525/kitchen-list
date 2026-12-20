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
tail=f'''<script type="module" src="sync.js?v={v}"></script>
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
