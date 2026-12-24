#!/usr/bin/env python3
"""App-Icons: Petrol-Kachel, Sonnengelb-Muenze mit Euro, Sparbalken."""
from PIL import Image, ImageDraw, ImageFont
import os
TEAL=(14,124,123); SUN=(255,183,3); INK=(23,48,66); WHITE=(255,255,255)
def make(size, maskable=False):
    im=Image.new("RGBA",(size,size),(0,0,0,0))
    d=ImageDraw.Draw(im)
    pad=int(size*0.10) if maskable else 0
    # Hintergrund (maskable: volle Flaeche, Inhalt in Safe-Zone)
    if maskable:
        d.rectangle([0,0,size,size],fill=TEAL)
    else:
        d.rounded_rectangle([0,0,size,size],radius=int(size*0.22),fill=TEAL)
    cx=size//2; cy=int(size*0.42)
    r=int(size*0.26)
    d.ellipse([cx-r,cy-r,cx+r,cy+r],fill=SUN)
    try:
        f=ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",int(size*0.34))
    except Exception:
        f=ImageFont.load_default()
    d.text((cx,cy),"€",font=f,fill=INK,anchor="mm")
    # Sparbalken unten
    x0=int(size*0.22); x1=int(size*0.78); y0=int(size*0.76); y1=int(size*0.83)
    d.rounded_rectangle([x0,y0,x1,y1],radius=(y1-y0)//2,fill=(223,242,241))
    d.rounded_rectangle([x0,y0,x0+int((x1-x0)*0.72),y1],radius=(y1-y0)//2,fill=SUN)
    return im
os.makedirs("icons",exist_ok=True)
make(192).save("icons/icon-192.png")
make(512).save("icons/icon-512.png")
make(512,maskable=True).save("icons/icon-maskable-512.png")
make(180).save("icons/icon-180.png")
print("icons ok")
