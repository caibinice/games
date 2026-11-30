"""Bake the original Riviera modular facades as tileable sRGB WebP. Requires Pillow."""
from pathlib import Path
from PIL import Image, ImageDraw
import random

DEST = Path(__file__).resolve().parents[1] / 'public/assets/riviera'
# plaster, deep trim, limestone, timber/shutter, awning
PALETTES = [
    ('#e7bf90','#a37f61','#fff0ce','#577d70','#3a7e73'),
    ('#df9e84','#a66d59','#ffe0b6','#566a73','#9d493a'),
    ('#e2d6bd','#9f9988','#f6efdf','#424f55','#527190'),
    ('#e4d5ac','#a09575','#fff0d4','#658283','#b47734'),
]

def paint(style, shop):
    rng = random.Random(931 + style * 39 + shop)
    wall,shadow,trim,wood,canvas = PALETTES[style]
    im=Image.new('RGB',(1024,256),wall); d=ImageDraw.Draw(im)
    def rect(x,y,w,h,c): d.rectangle((x,y,x+w-1,y+h-1),fill=c)
    for y in range(12,256,31 if style%2 else 58):
        rect(0,y,1024,2,shadow); rect(0,y+2,1024,1,trim)
        for x in range((y%3)*28,1024,92): rect(x,y+3,1,28,shadow)
    for j in range(4):
        x=j*256
        if shop:
            rect(x+7,32,243,215,shadow);rect(x+14,35,229,195,'#34444a')
            for k in range(3):
                a=x+19+73*k
                rect(a,77,68,145,'#657b81')
                d.polygon([(a,79),(a+67,79),(a+67,126),(a+9,164)],fill='#8c9c99')
                rect(a,187,68,34,'#404d50')
                for t in range(4):
                    rect(a+4+t*15,172-rng.randrange(9),9,25,rng.choice(['#ad8663','#979680','#597470']))
                rect(a+33,78,3,142,'#54554e')
            rect(x+7,18,243,46,wood);rect(x+15,22,226,2,trim)
            label=['R I V I E R A','L E   P O R T','M A R I N E','A T E L I E R'][j]
            d.text((x+128,40),label,fill='#fff3c9',anchor='mm',font_size=17)
            for k in range(21):
                col=canvas if k%2==0 else trim
                rect(x+3+k*12,62,12,18,col)
                d.pieslice((x+3+k*12,73,x+14+k*12,86),0,180,fill=col)
            rect(x+6,233,244,10,trim)
        else:
            # Shadow recess, stone casing, lintel and two deep shutters.
            rect(x+44,33,171,184,shadow);rect(x+50,31,154,178,trim)
            rect(x+55,39,145,164,'#474c49')
            for k in range(2):
                a=x+62+67*k
                for row in range(2):
                    b=46+76*row
                    rect(a,b,62,72,'#536d74')
                    d.polygon([(a,b),(a+61,b),(a+61,b+14),(a,b+49)],fill='#91a5a4')
                    if (j+k+row+style)%4==0: rect(a,b,17,71,'#b8ad98')
                rect(a+29,46,3,148,'#bcc3b7')
            for a in [x+21,x+207]:
                rect(a,42,27,151,wood)
                for y in range(46,190,6): rect(a+3,y,21,2,'#394e4f')
            rect(x+41,25,171,8,shadow);rect(x+35,21,183,7,trim)
            rect(x+37,204,179,10,shadow);rect(x+34,201,185,7,trim)
            if style in (0,1,3):
                for k in range(20):
                    a=x+35+k*10
                    rect(a,160,3,41,'#414b47')
                    if k%2==0:d.arc((a-3,163,a+10,184),80,285,fill='#60645c',width=2)
                rect(x+28,158,200,5,'#384540');rect(x+28,190,200,3,'#53605a')
            else:
                rect(x+16,192,224,15,trim);rect(x+16,207,224,8,shadow)
        rect(x,0,256,8,trim);rect(x,8,256,5,shadow);rect(x,247,256,9,trim)
    return im
if __name__ == '__main__':
    DEST.mkdir(parents=True,exist_ok=True)
    for s in range(4):
        for shop in (False,True):
            paint(s,shop).save(DEST/f'{"shops" if shop else "villas"}-{s}.webp',quality=90,method=6)
