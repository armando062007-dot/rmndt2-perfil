"""Build four original COLR/CPAL vector glyphs. No emoji artwork is imported.

Build-time requirements: fonttools and brotli. The website has no Python dependency.
The four original Unicode symbols are rendered by this local color font, not
image files or stacked browser emoji elements. Standard emoji fonts remain fallbacks.
"""
from pathlib import Path
import math
from fontTools.fontBuilder import FontBuilder
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.pens.cu2quPen import Cu2QuPen
from fontTools.pens.transformPen import TransformPen
from fontTools.svgLib.path import parse_path
from fontTools.colorLib.builder import buildCOLR, buildCPAL
from fontTools.ttLib import TTFont

ROOT = Path(__file__).resolve().parents[1]
GLYPHS = {}
LAYERS = {}
ART = {}
PALETTE = []
ORDER = ['.notdef']


def color_index(color):
    if color not in PALETTE:
        PALETTE.append(color)
    return PALETTE.index(color)


def shape(name, color, path):
    layer = f'{name}.layer{len(LAYERS[name])}'
    pen = TTGlyphPen(None)
    # Drawing coordinates use a downward Y axis; font outlines use upward Y.
    transformed = TransformPen(Cu2QuPen(pen, 0.8, reverse_direction=True), (1, 0, 0, -1, 0, 900))
    parse_path(path, transformed)
    GLYPHS[layer] = pen.glyph()
    ORDER.append(layer)
    LAYERS[name].append((layer, color_index(color)))
    ART[name].append((color, path))


def rect(x, y, w, h, radius=0):
    r = radius
    return f'M{x+r} {y}H{x+w-r}Q{x+w} {y} {x+w} {y+r}V{y+h-r}Q{x+w} {y+h} {x+w-r} {y+h}H{x+r}Q{x} {y+h} {x} {y+h-r}V{y+r}Q{x} {y} {x+r} {y}Z'


def ellipse(x, y, rx, ry=None):
    ry = rx if ry is None else ry
    return f'M{x-rx} {y}A{rx} {ry} 0 1 0 {x+rx} {y}A{rx} {ry} 0 1 0 {x-rx} {y}Z'


def poly(points):
    return 'M' + ' '.join(f'{x},{y}' for x, y in points) + 'Z'


def line(points, width):
    result = ''
    for (x1, y1), (x2, y2) in zip(points, points[1:]):
        length = math.hypot(x2-x1, y2-y1)
        if not length:
            continue
        dx, dy = -(y2-y1)/length*width/2, (x2-x1)/length*width/2
        result += poly([(x1+dx,y1+dy),(x2+dx,y2+dy),(x2-dx,y2-dy),(x1-dx,y1-dy)])
    return result + ''.join(ellipse(x, y, width/2) for x, y in points)


def snowflake(name, cx, cy, r, color='#effbff'):
    paths = ''
    for index in range(6):
        a = index * math.pi / 3
        tip = (cx + math.cos(a)*r, cy + math.sin(a)*r)
        paths += line([(cx,cy),tip], r*.105)
        mid = (cx+math.cos(a)*r*.62, cy+math.sin(a)*r*.62)
        for turn in [-.8,.8]:
            paths += line([mid,(mid[0]+math.cos(a+turn)*r*.28,mid[1]+math.sin(a+turn)*r*.28)],r*.08)
    shape(name,color,paths)


def sparkle(cx, cy, r):
    s = r*.26
    return f'M{cx} {cy-r}Q{cx+s} {cy-s} {cx+r} {cy}Q{cx+s} {cy+s} {cx} {cy+r}Q{cx-s} {cy+s} {cx-r} {cy}Q{cx-s} {cy-s} {cx} {cy-r}Z'


def begin(name):
    ORDER.append(name)
    LAYERS[name] = []
    ART[name] = []


begin('laptop')
n = 'laptop'
shape(n,'#203343',ellipse(510,825,395,24))
shape(n,'#31445a',rect(204,248,638,402,32))
shape(n,'#b0c9d6',rect(216,256,614,377,23))
shape(n,'#243d59',rect(230,270,586,348,14))
shape(n,'#3185ba',rect(244,284,558,318,9))
shape(n,'#4ca3d2',poly([(244,284),(802,284),(244,580)]))
shape(n,'#89d2e9',poly([(254,292),(707,292),(641,325),(254,325)]))
shape(n,'#286da3',poly([(710,350),(802,300),(802,602),(320,602)]))
snowflake(n,524,445,111)
shape(n,'#27384d',poly([(204,632),(842,632),(925,792),(886,824),(119,824),(78,793)]))
shape(n,'#cbd6e1',poly([(218,641),(828,641),(899,785),(103,785)]))
shape(n,'#8799ac',poly([(103,785),(899,785),(878,809),(126,809)]))
shape(n,'#52657e',poly([(258,659),(786,659),(822,728),(219,728)]))
for row in range(3):
    for col in range(9):
        x = 257 + col*60 - row*9
        shape(n,'#d5e1ea',rect(x,666+row*20,43,12,3))
shape(n,'#a4b4c7',rect(405,745,188,27,7))
shape(n,'#eef4f8',rect(399,740,188,27,7))
# The cap, fur trim and snowflake are drawn into the same glyph as the laptop.
shape(n,'#872d43','M101 285C112 193 170 93 282 96C358 98 389 157 398 209L337 229C322 184 298 182 281 195L274 280Z')
shape(n,'#c63b4b','M119 270C135 184 191 110 278 114C335 117 367 157 375 199L348 208C319 157 283 165 262 207L247 272Z')
shape(n,'#e66b6e','M145 239C170 171 220 132 272 129C213 151 188 204 179 243Z')
shape(n,'#d5dbe2',rect(91,256,215,59,27))
shape(n,'#fff4e0',rect(92,249,211,53,25))
shape(n,'#d5dbe2',ellipse(382,218,38))
shape(n,'#fff4e0',ellipse(374,210,34))

begin('scales')
n = 'scales'
shape(n,'#263641',ellipse(500,837,329,22))
shape(n,'#866027',rect(438,750,125,53,20))
shape(n,'#a66b25','M292 811Q500 741 708 811L731 842H269Z')
shape(n,'#f5ca5b','M313 808Q500 754 687 808L700 826H300Z')
shape(n,'#9f6b24',rect(477,221,47,564,21))
shape(n,'#e9b83e',rect(485,237,31,541,15))
shape(n,'#ffe69b',rect(489,249,9,510,4))
shape(n,'#b87e26',line([(208,359),(500,314),(792,359)],33))
shape(n,'#f6ce63',line([(212,350),(500,306),(788,350)],18))
shape(n,'#ffe89d',ellipse(207,352,23)+ellipse(792,352,23))
shape(n,'#b38836',line([(207,365),(140,554),(276,554),(207,365)],10)+line([(792,365),(724,554),(860,554),(792,365)],10))
shape(n,'#f8d66b',line([(207,365),(150,550)],4)+line([(792,365),(734,550)],4))
shape(n,'#8c5823','M101 548H313Q302 673 207 678Q113 668 101 548ZM686 548H900Q886 673 793 678Q698 668 686 548Z')
shape(n,'#e5ad35','M113 560H302Q281 645 208 652Q134 641 113 560ZM697 560H888Q867 645 794 652Q719 641 697 560Z')
shape(n,'#ffe18a','M114 558H302L293 577H123ZM698 558H888L879 577H707Z')
shape(n,'#ffea9e',ellipse(500,193,39))
shape(n,'#e2ab32',ellipse(509,201,25))
shape(n,'#9b263b','M493 244C418 185 365 212 394 279C417 318 465 282 493 266L443 353L490 337L510 361L524 265C560 307 616 310 625 269C641 207 575 196 517 244Z')
shape(n,'#e14955','M487 248C436 216 402 221 411 263C427 281 461 263 487 248ZM525 248C563 225 606 225 605 265C583 284 549 264 525 248Z')
shape(n,'#ff8a83',line([(421,240),(459,246)],9)+line([(551,247),(590,239)],8))
shape(n,'#c73246',rect(486,236,45,43,12))
shape(n,'#f06d70',rect(492,242,13,30,5))

begin('dragon')
n = 'dragon'
shape(n,'#233e35',ellipse(518,838,336,21))
# Tail and wing form a single recognisable curled dragon silhouette.
shape(n,'#174e42','M438 523C504 396 623 303 774 263L709 358L809 356L750 454L831 473L731 550L594 607Z')
shape(n,'#5b9d64','M493 528L726 315L669 392L753 389L701 462L761 478L688 516L566 563Z')
shape(n,'#c3cc79',line([(518,542),(704,354)],14)+line([(557,536),(691,447)],9))
shape(n,'#1d5b47','M320 296C304 254 326 213 364 214C408 209 461 240 470 291C547 312 579 384 549 454C526 510 472 550 477 616C478 695 568 734 650 683C722 635 760 548 713 486L764 451C854 561 820 720 696 790C562 872 359 810 305 686C271 610 287 534 308 464L266 404L151 402C100 396 96 345 139 324L245 285Z')
shape(n,'#4eaa70','M331 307C322 273 340 238 370 240C413 239 448 262 450 308C516 337 540 387 520 435C499 488 443 541 448 621C458 712 557 766 665 707C740 661 778 567 741 514C784 602 765 709 675 759C558 829 381 775 334 675C300 606 318 532 336 459L279 380L153 377C127 374 123 351 152 345L250 312Z')
shape(n,'#85c987','M332 477C377 496 396 534 386 596C365 675 428 755 504 774C424 760 365 711 350 653C335 596 351 540 332 477Z')
shape(n,'#b4d990','M246 337Q302 306 341 330L334 354Q281 339 250 357Z')
shape(n,'#e6c876','M338 252Q307 212 331 149Q338 194 364 215ZM420 267Q450 228 489 228Q459 247 448 282Z')
shape(n,'#fff2ca',ellipse(331,323,26,32))
shape(n,'#173a37',ellipse(337,326,12,22))
shape(n,'#ffffff',ellipse(333,317,5))
shape(n,'#16483c',ellipse(154,351,8,6))
shape(n,'#225740',line([(161,374),(222,384),(271,372)],9))
shape(n,'#419264',ellipse(421,372,16)+ellipse(465,398,13)+ellipse(508,586,15)+ellipse(665,745,13))
shape(n,'#326c49','M363 695L330 752L260 765L241 800H359L402 735ZM555 752L550 807H685L681 776L626 761Z')
shape(n,'#e0cf83',poly([(264,790),(274,765),(285,790)])+poly([(290,790),(302,766),(313,790)])+poly([(576,801),(587,779),(598,801)])+poly([(605,801),(615,781),(626,801)]))
# Integrated knitted scarf: red collar and a flowing end, not a second emoji.
shape(n,'#8d283f','M284 414Q396 448 494 410L506 466Q407 515 303 469ZM423 472L491 462L534 639L507 669L461 646Z')
shape(n,'#d94551','M292 420Q394 452 489 419L493 453Q400 493 309 457ZM437 485L476 479L517 631L483 632Z')
shape(n,'#f47770',line([(319,434),(327,463)],6)+line([(356,443),(365,475)],6)+line([(395,444),(403,475)],6)+line([(436,437),(444,466)],6)+line([(463,525),(489,520)],7)+line([(474,572),(501,567)],7))
shape(n,'#f2b885',poly([(482,635),(490,658),(498,638)])+poly([(504,635),(511,657),(518,631)]))

begin('sparkles')
n = 'sparkles'
shape(n,'#8b6228',sparkle(520,439,288))
shape(n,'#f3bd3e',sparkle(519,428,264))
shape(n,'#ffe28b',sparkle(500,403,183))
shape(n,'#fff4b7',sparkle(486,374,101))
shape(n,'#d79c2c',sparkle(189,239,99)+sparkle(799,624,88))
shape(n,'#ffe28b',sparkle(182,231,81)+sparkle(790,616,70))
snowflake(n,771,222,105,'#e7f7f3')
snowflake(n,202,710,78,'#b9e3e2')
shape(n,'#255f45','M616 691Q674 620 722 623L713 673L755 685L706 716L707 751L654 733ZM678 703Q715 635 800 663L777 699L816 722L763 742L759 778L708 751Z')
shape(n,'#70a76a','M641 699Q681 658 706 652L681 693L707 711L667 716ZM697 711L773 685L742 716L775 731L729 738Z')
shape(n,'#a12b43',ellipse(672,748,34)+ellipse(723,770,33)+ellipse(724,720,33))
shape(n,'#d44b59',ellipse(666,739,23)+ellipse(715,761,22)+ellipse(716,711,22))
shape(n,'#ffaf9b',ellipse(660,733,7)+ellipse(710,754,7)+ellipse(712,705,7))

pen = TTGlyphPen(None)
GLYPHS['.notdef'] = pen.glyph()
for name, layers in LAYERS.items():
    # The fallback must cover the complete design. A tiny base outline can make
    # some color-font renderers offset or clip the other colored contours.
    fallback = TTGlyphPen(GLYPHS)
    for layer, _ in layers:
        fallback.addComponent(layer, (1, 0, 0, 1, 0, 0))
    GLYPHS[name] = fallback.glyph()

fb = FontBuilder(1000, isTTF=True)
fb.setupGlyphOrder(ORDER)
CHARACTERS = {0x1F4BB: 'laptop', 0x2696: 'scales', 0x1F409: 'dragon', 0x2728: 'sparkles'}
fb.setupCharacterMap(CHARACTERS)
fb.setupGlyf(GLYPHS)
fb.setupHorizontalMetrics({name: (1000, getattr(GLYPHS[name], 'xMin', 0)) for name in ORDER})
fb.setupHorizontalHeader(ascent=900, descent=-100)
fb.setupNameTable({
    'familyName': 'Nuruxion Holiday Icons', 'styleName': 'Regular',
    'uniqueFontIdentifier': 'Nuruxion-Holiday-Icons-1.0',
    'fullName': 'Nuruxion Holiday Icons Regular', 'psName': 'NuruxionHolidayIcons-Regular',
    'version': 'Version 1.000', 'copyright': 'Original icon artwork for RMNDT2. No third-party emoji artwork included.',
})
fb.setupOS2(sTypoAscender=900, sTypoDescender=-100, usWinAscent=950, usWinDescent=100)
fb.setupPost()
fb.setupMaxp()
fb.font['COLR'] = buildCOLR(LAYERS, version=0, glyphMap=fb.font.getReverseGlyphMap())
fb.font['CPAL'] = buildCPAL([[tuple(int(c.lstrip('#')[i:i+2],16)/255 for i in (0,2,4))+(1.0,) for c in PALETTE]])
fb.font.recalcTimestamp = False
fb.font['head'].created = fb.font['head'].modified = 3878755200
out = ROOT / 'dist'
fb.save(str(out / 'nuruxion-holiday-icons.ttf'))
fb.font.flavor = 'woff2'
fb.save(str(out / 'nuruxion-holiday-icons.woff2'))

font = TTFont(out / 'nuruxion-holiday-icons.woff2')
assert font.getBestCmap() == CHARACTERS
assert 'COLR' in font and 'CPAL' in font
assert not any(t in font for t in ['SVG ', 'CBDT', 'CBLC', 'sbix'])
assert len(font['COLR'].ColorLayers) == 4
print('Four vector-only color font glyphs verified:', (out / 'nuruxion-holiday-icons.woff2').stat().st_size, 'bytes')

# Optional local QA sheet; this is never served by the website or copied to GitHub.
if '--preview' in __import__('sys').argv:
    preview = ROOT.parent / 'outputs' / 'holiday-font-proof.svg'
    preview.parent.mkdir(exist_ok=True)
    parts = ['<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="300" viewBox="0 0 4000 1000"><rect width="4000" height="1000" fill="#173b32"/>']
    for i, name in enumerate(ART):
        parts.append(f'<g transform="translate({i*1000} 0)">')
        parts.extend(f'<path fill="{color}" d="{path}"/>' for color, path in ART[name])
        parts.append('</g>')
    preview.write_text(''.join(parts)+'</svg>', encoding='utf8')
    from PIL import Image, ImageDraw, ImageFont
    proof = Image.new('RGB', (1200, 320), '#173b32')
    draw = ImageDraw.Draw(proof)
    actual_font = ImageFont.truetype(str(out / 'nuruxion-holiday-icons.ttf'), 290)
    for index, character in enumerate(['💻', '⚖', '🐉', '✨']):
        draw.text((index*300+5, 290), character, font=actual_font, anchor='ls', embedded_color=True)
    proof.save(preview.with_name('holiday-font-actual.png'))
