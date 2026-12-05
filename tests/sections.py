import asyncio, sys
from playwright.async_api import async_playwright
from PIL import Image
import os
OUT=os.path.join(os.path.dirname(os.path.abspath(__file__)),'shots','')
os.makedirs(OUT,exist_ok=True)
which=sys.argv[1]; ids=sys.argv[2].split(',')
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(args=['--no-sandbox','--use-gl=swiftshader','--enable-unsafe-swiftshader','--autoplay-policy=no-user-gesture-required'])
        w,h=(1440,900) if which=='d' else (390,780)
        pg=await b.new_page(viewport={'width':w,'height':h}); errs=[]
        pg.on('pageerror',lambda e:errs.append(str(e)[:240]))
        pg.on('console',lambda m:errs.append(m.text[:200]) if m.type=='error' else None)
        await pg.goto('http://localhost:8766/index.html'); await pg.wait_for_timeout(2600)
        ims=[]
        if 'open' in ids:
            f=OUT+f's-{which}-open.png'; await pg.screenshot(path=f); ims.append(f)
        await pg.click('#skip'); await pg.wait_for_timeout(1300)
        for i in ids:
            if i=='open': continue
            off=0
            if ':' in i: i,off=i.split(':'); off=int(off)
            await pg.evaluate(f"(()=>{{const e=document.getElementById('{i}');document.documentElement.style.scrollBehavior='auto';scrollTo(0,e.getBoundingClientRect().top+scrollY+{off})}})()")
            await pg.wait_for_timeout(3600)
            f=OUT+f's-{which}-{i}-{off}.png'; await pg.screenshot(path=f); ims.append(f)
        ov=await pg.evaluate("document.documentElement.scrollWidth-innerWidth")
        print(which,'overflow',ov,'errors',errs)
        cols=2 if which=='d' else 6; tw=1000 if which=='d' else 390; th=int(tw*h/w)
        s=Image.new('RGB',(cols*tw,((len(ims)+cols-1)//cols)*th))
        for k,f in enumerate(ims): s.paste(Image.open(f).resize((tw,th)),((k%cols)*tw,(k//cols)*th))
        s.save(OUT+f'sheet-{which}-{sys.argv[3]}.png'); await b.close()
asyncio.run(main())
