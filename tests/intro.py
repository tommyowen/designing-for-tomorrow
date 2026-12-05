import asyncio
from playwright.async_api import async_playwright
from PIL import Image
import os
OUT=os.path.join(os.path.dirname(os.path.abspath(__file__)),'shots','')
os.makedirs(OUT,exist_ok=True)
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(args=['--no-sandbox','--use-gl=swiftshader','--enable-unsafe-swiftshader'])
        for name,(w,h),path in [('d',(1440,900),'answer')]:
            pg=await b.new_page(viewport={'width':w,'height':h}); errs=[]; ims=[]
            pg.on('pageerror',lambda e:errs.append(str(e)[:200]))
            async def shot():
                f=OUT+f'q-{name}-{len(ims)}.png'; await pg.screenshot(path=f); ims.append(f)
            await pg.goto('http://localhost:8766/index.html'); await pg.wait_for_timeout(2400)
            await pg.click('#open .chips button:nth-child(2)')
            await pg.wait_for_selector('#tray .opt',timeout=40000); await pg.wait_for_timeout(900); await shot()
            await pg.click('#tray .opt:nth-of-type(%d)' % (2 if path=='answer' else 1)); await pg.wait_for_timeout(1500)
            await pg.wait_for_selector('#tray .opt:not(.picked):not(.passed)',timeout=30000); await pg.wait_for_timeout(900); await shot()
            await pg.click('#tray .opt:nth-of-type(1)'); await pg.wait_for_timeout(1300)
            await pg.wait_for_selector('#tray .opt:not(.picked):not(.passed)',timeout=30000); await pg.wait_for_timeout(900); await shot()
            await pg.click('#tray .opt:nth-of-type(1)'); await pg.wait_for_timeout(2000); await shot()
            await pg.wait_for_selector('#under.live',timeout=40000); await pg.wait_for_timeout(2200); await shot()
            print(name,errs)
            tw,th=(720,450) if w>400 else (300,600)
            s=Image.new('RGB',(tw*len(ims),th))
            for k,f in enumerate(ims): s.paste(Image.open(f).resize((tw,th)),(k*tw,0))
            s.save(OUT+f'q-{name}.png'); await pg.close()
        await b.close()
asyncio.run(main())
