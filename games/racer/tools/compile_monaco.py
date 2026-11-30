"""Compile an OSM bbox extract into the browser's compact Monaco ODbL dataset.
Usage: python compile_monaco.py downloaded.osm assets/maps/monaco.json
"""
import heapq
import json
import math
import re
import sys
import xml.etree.ElementTree as ET
from pathlib import Path

ORIGIN = (43.7357, 7.4244)
BOUND = [7.414,43.7305,7.436,43.7413]
ROAD_CLASSES = {'raceway','primary','primary_link','secondary','secondary_link','tertiary','residential','unclassified','living_street','service'}
TUNNEL_IDS = {'4230891','1230247123','1470365907'}
def tags(e):
    return {a.get('k'):a.get('v') for a in e.findall('tag')}
def refs(e, name='nd', key='ref'):
    return [q.get(key) for q in e.findall(name)]
def meters(node):
    lat,lon=float(node.get('lat')),float(node.get('lon'))
    return (round((lon-ORIGIN[1])*111319.5*math.cos(math.radians(ORIGIN[0])),2),round((ORIGIN[0]-lat)*111319.5,2))
def append_way(graph, nodes):
    for a,b in zip(nodes,nodes[1:]):
        graph.setdefault(a,[]).append(b)
        graph.setdefault(b,[]).append(a)
def connect(graph, points, start, end):
    q=[(0,start)]; costs={start:0}; prev={}
    while q:
        d,n=heapq.heappop(q)
        if d!=costs[n]:
            continue
        if n==end:
            result=[n]
            while n!=start:
                n=prev[n];result.append(n)
            return result[::-1]
        for other in graph.get(n,[]):
            dist=d+math.dist(points[n],points[other])
            if dist<costs.get(other,math.inf):
                costs[other]=dist;prev[other]=n;heapq.heappush(q,(dist,other))
    raise ValueError('OSM circuit connector is missing')
def open_chain(graph,start):
    order=[start]
    while True:
        unused=[v for v in graph.get(order[-1],[]) if len(order)==1 or v!=order[-2]]
        if not unused:
            return order
        if len(unused)!=1 or unused[0] in order:
            raise ValueError('Unexpected circuit topology')
        order.append(unused[0])
def stitch(ways):
    path=list(ways.pop())
    while ways:
        for i,w in enumerate(ways):
            if w[0]==path[-1] or w[-1]==path[-1]:
                if w[-1]==path[-1]:w=w[::-1]
                path.extend(w[1:]);ways.pop(i);break
        else:raise ValueError('Disconnected harbour outline')
    assert path[0]==path[-1]
    return path
def number(value):
    m=re.match(r'^[ ]*(\d+(?:\.\d+)?)\s*(?:m)?$',value or '')
    return float(m[1]) if m else 0
def main(src,dest):
    root=ET.parse(src).getroot()
    points={n.get('id'):meters(n) for n in root.findall('node')}
    ways={w.get('id'):(refs(w),tags(w)) for w in root.findall('way')}
    rel={e.get('id'):e for e in root.findall('relation')}
    graph, streets, tunnels = {},{},set()
    for ident,(nodes,t) in ways.items():
        if t.get('highway') in ROAD_CLASSES and all(a in points for a in nodes):
            append_way(streets,nodes)
    # Discard the pit lane and two disconnected fragments through Casino Square.
    # The latter are reconnected through genuine adjacent OSM street edges.
    for m in rel['148194'].findall('member'):
        ident=m.get('ref')
        if m.get('type')!='way' or m.get('role') or ident in {'1551240830','1551240829','1388331347'}:
            continue
        nodes,_=ways[ident];append_way(graph,nodes)
        if ident in TUNNEL_IDS:
            tunnels.update(nodes)
    order=open_chain(graph,'918118157')
    assert order[-1]=='21912962'
    join=connect(streets,points,order[-1],order[0])
    length=sum(math.dist(points[a],points[b]) for a,b in zip(join,join[1:]))
    assert length<380, length
    order=order+join[1:-1]
    # Start on Boulevard Albert 1er, in the direction of Sainte-Dévote.
    j=order.index('1074585009')
    order=order[j:]+order[:j]
    if '1690130866' not in order[:60]:
        order=order[:1]+order[1:][::-1]
    route=[[*points[a],int(a in tunnels)] for a in order]
    nroute=[p[:2] for p in route]
    samples=nroute[::2]
    def nearby(p,r):
        return any((x-p[0])**2+(z-p[1])**2<r*r for x,z in samples)
    def coords(refs):
        return [points[r] for r in refs if r in points]
    def area(p):
        return abs(sum(x*Z-X*z for (x,z),(X,Z) in zip(p,p[1:]))) / 2
    buildings=[]; backdrop=[]; gardens=[]; piers=[]
    tree_sites=[points[n.get('id')] for n in root.findall('node') if tags(n).get('natural')=='tree' and nearby(points[n.get('id')],175)]
    for ident,(ids,t) in ways.items():
        p=coords(ids)
        if not p or len(ids)!=len(p):
            continue
        if ids[0]==ids[-1] and len(p)>=4 and (t.get('leisure') in {'garden','park'} or t.get('landuse')=='grass') and nearby(p[0],215):
            gardens.append(p[:-1])
        if t.get('man_made')=='pier' and len(p)>=2 and nearby(p[0],350):
            piers.append([int(ids[0]==ids[-1]),p])
        if t.get('building') and t['building']!='no' and len(p)>=5 and ids[0]==ids[-1] and 35<=area(p)<=33000 and nearby(p[0],230):
            height=number(t.get('height')) or number(t.get('building:levels'))*3.25 or min(23, 7+math.sqrt(area(p))*.55)
            buildings.append([round(min(86,height),1),int(ident)%7,p[:-1]])
        if t.get('highway') in ROAD_CLASSES and len(p)>1 and t.get('tunnel')!='yes' and any(nearby(k,215) for k in p[::max(1,len(p)//5)]):
            backdrop.append([3.4 if t['highway'] in ('service','living_street') else 5.4,p])
    port=stitch([ways[m.get('ref')][0] for m in rel['2221179'].findall('member') if m.get('role')=='outer'])
    data={'source':'OpenStreetMap contributors','license':'ODbL-1.0','sourceUrl':'https://www.openstreetmap.org/relation/148194','bbox':BOUND,'origin':ORIGIN,'route':route,'harbour':coords(port[:-1]),'buildings':buildings,'streets':backdrop,'treeSites':tree_sites,'gardens':gardens,'piers':piers}
    Path(dest).write_text(json.dumps(data,separators=(',',':'))+'\n',encoding='utf-8')
    print(f"{len(route)} circuit nodes; {len(buildings)} buildings; {len(backdrop)} road segments; connector {length:.1f} m")
if __name__=='__main__':
    main(*sys.argv[1:])
