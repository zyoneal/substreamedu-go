/**
 * The sculpture is the intersection of two extruded texts, ray-marched from their 2D distance fields.
 * From the front it reads as the English phrase, from the side as its meaning.
 */
export const VERTEX_SHADER = `#version 300 es
in vec2 p; void main(){ gl_Position=vec4(p,0.,1.); }`;

export const FRAGMENT_SHADER = `#version 300 es
precision highp float; precision highp sampler2DArray;
uniform sampler2DArray T; uniform vec2 R; uniform vec2 off; uniform float aa,zoom,th,el,dist,mph,ero,city,wall,tm; uniform vec2 ph; uniform vec3 C[4]; uniform vec3 tgt;
out vec4 o;
uniform float depth; // Half-depth of a readable card. Full-size scenes keep the whole cube.
vec2 slab;
float facing;
const float H=1., S=3.3;  // half the cube edge and the city step
vec2 cel; vec2 lay; float mm, ey; vec2 fill=vec2(0.); // fill: seen face-on, gaps between layers close and letters become solid
float hash(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5); }
float tx(float u,float v,float l){ return textureLod(T,vec3(vec2(u,v)*.5+.5,l),0.).r*2.; }
float A(vec2 q){ float a=tx(q.x,q.y,lay.x*2.); return mm>0.?mix(a,tx(q.x,q.y,lay.y*2.),mm):a; }
float B(vec2 q){ float a=tx(q.x,q.y,lay.x*2.+1.); return mm>0.?mix(a,tx(q.x,q.y,lay.y*2.+1.),mm):a; }
// English reads along -z, the meaning along -x (mirrored so that it reads left to right)
float map(vec3 p){ float d=max(A(p.xy)-fill.y,B(vec2(-p.z,p.y))-fill.x);
  if(depth<1.) d=max(d,max(abs(p.z)-slab.x,abs(p.x)-slab.y));
  if(ey>0.){ vec3 q=p*5.3; float g=dot(sin(q),cos(q.zxy*1.27))*.5+dot(sin(q*2.7),cos(q.yzx*2.9))*.28; d=d+ey*(.17+.2*g); }
  return d; }
float mapn(vec3 p){ vec3 b=abs(p)-1.; return max(map(p),max(b.x,max(b.y,b.z))); }
void cell(vec2 c){ cel=c; if(c==vec2(0.)){ lay=ph; mm=mph; ey=ero; } else { float h=hash(c); lay=vec2(floor(h*4.)); mm=0.; ey=0.; } }
float rise(vec2 c){ if(c==vec2(0.)) return 0.; float r=length(c); return -2.4*(1.-smoothstep(0.,1.,city*3.2-r*.22-hash(c+9.)*.35)); }
vec2 box(vec3 ro,vec3 ird){ vec3 a=(-H-ro)*ird,b=(H-ro)*ird; vec3 n=min(a,b),f=max(a,b); return vec2(max(max(n.x,n.y),n.z),min(min(f.x,f.y),f.z)); }
float march(vec3 ro,vec3 rd,float t0,float t1,int n){ float t=max(t0,0.)+.001; float k=ey>0.?.62:1.;
  for(int i=0;i<n;i++){ float d=map(ro+rd*t); if(d<.0016) return t; t+=max(d*k,.003); if(t>t1) break; } return -1.; }
float occ(vec3 ro,vec3 rd,float t0,float t1){ float t=max(t0,.0)+.02,r=1.; 
  for(int i=0;i<26;i++){ if(t>t1) break; float d=map(ro+rd*t); r=min(r,.5+14.*d/(1.+t*.6)); if(r<.02) return 0.; t+=clamp(d,.02,.3); } return smoothstep(0.,1.,clamp(r,0.,1.)); }
// walk the city cells
float trace(vec3 ro,vec3 rd,out vec2 hc){ vec3 ird=1./rd; hc=vec2(0.);
  if(city<=0.){ cell(vec2(0.)); vec2 b=box(ro,ird); if(b.x>b.y||b.y<0.) return -1.; return march(ro,rd,b.x,b.y,72); }
  float te=max(0.,(H-ro.y)*ird.y); vec3 s=ro+rd*te; vec2 c=floor(s.xz/S+.5); 
  for(int i=0;i<22;i++){ float y=rise(c); 
    if(y>-2.3&&max(abs(c.x),abs(c.y))<14.){ cell(c); vec3 q=ro-vec3(c.x*S,y,c.y*S); vec2 b=box(q,ird); if(b.x<b.y&&b.y>0.){ float t=march(q,rd,b.x,b.y,34); if(t>0.&&ro.y+rd.y*t>-H){ hc=c; return t; } } }
    vec2 e=((c+.5*sign(rd.xz))*S-ro.xz)*ird.xz; float tn=min(e.x,e.y); if(ro.y+rd.y*tn<-H) break; c+= e.x<e.y?vec2(sign(rd.x),0.):vec2(0.,sign(rd.z)); }
  return -1.; }
float shadow(vec3 p,vec3 l){ vec3 il=1./l; 
  if(city<=0.){ cell(vec2(0.)); vec2 b=box(p,il); return b.x<b.y&&b.y>0.?occ(p,l,b.x,b.y):1.; }
  float r=1.; vec2 c0=floor(p.xz/S+.5); for(int i=0;i<3;i++){ vec2 c=c0+(i==0?vec2(0.):i==1?vec2(sign(l.x),0.):vec2(0.,sign(l.z))); float y=rise(c); if(y<-2.3) continue; cell(c); vec3 q=p-vec3(c.x*S,y,c.y*S); vec2 b=box(q,il); if(b.x<b.y&&b.y>0.) r=min(r,occ(q,l,b.x,b.y)); } return r; }
const vec3 L=normalize(vec3(.62,1.05,.5));
vec3 room(vec3 ro,vec3 rd){ // floor and two walls; the walls carry exact shadows of both languages
  float tf=(-H-.0-ro.y)/rd.y, tb=(-wall-ro.z)/rd.z, tl=(-wall-ro.x)/rd.x; if(tf<0.)tf=1e5;
  if(tb<0.||rd.z>0.)tb=1e5; if(tl<0.||rd.x>0.)tl=1e5; // a leaning camera can stand behind a wall: look through its back
  float t=min(tf,min(tb,tl)); vec3 p=ro+rd*t; vec3 c=C[0]; float k=1.;
  cell(vec2(0.));
  float open=1.-smoothstep(0.,.25,city);
  if(t==tf){ float s=1.; if(t<200.) s=shadow(p+vec3(0.,.003,0.),L); 
    float ao=1.-.45*exp(-2.2*max(0.,length(max(abs(p.xz)-H,0.))))*open*(1.-ero*.6); k=mix(.42,1.,s)*ao; 
    float cr=max(0.,min(p.x+wall,p.z+wall)); k*=1.-.22*exp(-cr*1.1)*open; }
  else { vec2 q=t==tb?p.xy:vec2(-p.z,p.y); float d=max(abs(q.x),abs(q.y))<1.?(t==tb?A(q):B(q)):.2; 
    if(ey>0.) d+=ey*.12; float s=smoothstep(-.035,.03,d); float seen=smoothstep(.1,.35,t==tb?abs(cos(th)):abs(sin(th))); // edge-on, a shadow shrinks to noisy stripes
    if(depth<1.) seen*=1.-facing; // No duplicate lettering behind the card at rest.
    k=mix(mix(1.,.36,open*seen),1.,s)*(t==tb?.93:.84);
    k*=1.-.22*exp(-(p.y+H)*1.1)*open; float o2=max(0.,t==tb?p.x+wall:p.z+wall); k*=1.-.2*exp(-o2*1.1)*open; }
  vec3 col=c*k; return mix(col,c,city*(1.-exp(-t*.012))); }
vec3 px(vec2 fc){
  vec2 uv=(fc*2.-R)/min(R.x,R.y)-off; uv/=zoom;
  float ct=cos(th),st=sin(th),ce=cos(el),se=sin(el);
  float kz=smoothstep(.9,.985,ct)*(1.-city), kx=smoothstep(.9,.985,st)*(1.-city);
  // Near either reading angle, close the cuts from the hidden text and shorten the extrusion.
  vec2 face=vec2(kz,kx)*(1.-min(ero*4.,1.));
  facing=max(face.x,face.y);
  slab=mix(vec2(1.),vec2(depth),face);
  fill=face*(depth<1.?1.5:.5);
  vec3 f=-vec3(st*ce,se,ct*ce), r=vec3(ct,0.,-st), u=cross(r,f);
  vec3 ro=tgt-f*dist, rd=normalize(f*dist+(r*uv.x+u*uv.y));
  vec2 hc; float t=trace(ro,rd,hc); vec3 col;
  if(t>0.){ float y=rise(hc); cell(hc); vec3 g=ro+rd*t, p=g-vec3(hc.x*S,y,hc.y*S); vec2 e=vec2(depth<1.?.004:.012,0.);
    float d0=mapn(p); vec3 n=normalize(vec3(mapn(p+e.xyy)-d0,mapn(p+e.yxy)-d0,mapn(p+e.yyx)-d0)+1e-6);
    // Facing one language, slices of the other one merge into a single clean surface
    float kf=facing;
    float flat_=0.; vec3 a=n*n, base=C[1];
    if(depth<1.){
      // Let the true slab normals light the edges without bevels filling small counters.
      vec3 ink=kz>kx?C[1]:C[2];
      vec3 edge=mix(ink*.18,ink*1.12+vec3(.03),max(n.y,0.));
      base=mix(edge,ink,smoothstep(.25,.92,abs(kz>kx?n.z:n.x)));
      flat_=kf;
    }else if(kf>0.){ bool F=kz>kx; vec2 q=F?p.xy:vec2(-p.z,p.y), h=vec2(.012,0.); float own=F?A(q):B(q), oth=F?B(vec2(-p.z,p.y)):A(p.xy);
      vec2 g2=F?vec2(A(q+h.xy)-A(q-h.xy),A(q+h.yx)-A(q-h.yx)):vec2(B(q+h.xy)-B(q-h.xy),B(q+h.yx)-B(q-h.yx)); g2/=max(length(g2),1e-4);
      float wallF=smoothstep(.35,.75,abs(F?n.x:n.z))*step(-.012,own); // a real side wall of the letter
      float bev=smoothstep(-.03,-.002,own)*.55; vec3 nf=F?vec3(g2*bev,1.):vec3(1.,g2.y*bev,-g2.x*bev);
      vec3 ns=F?vec3(sign(n.x),0.,.0):vec3(0.,0.,sign(n.z)); base=mix(F?C[1]:C[2],F?C[2]:C[1],wallF); n=normalize(mix(n,mix(normalize(nf),ns,wallF),kf)); flat_=kf; }
    base=mix(C[1]*a.z+C[2]*a.x+C[3]*a.y,base,flat_);
    float sh=dot(n,L)>0.?shadow(g+n*.02,L):0.; cell(hc);
    float ao=0.,w=.55; for(int i=1;i<5;i++){ float h=.05*float(i*i)*.6+.02; vec3 q=p+n*h; float d=max(map(q),max(max(abs(q.x),abs(q.y)),abs(q.z))-1.); ao+=(h-min(d,h))/h*w; w*=.62; } ao=mix(clamp(1.-ao*.62,0.,1.),1.,flat_); sh=mix(sh,1.,flat_);
    float df=max(dot(n,L),0.)*sh; 
    // far faces sink into the room colour
    float dep=clamp(dot(p,f)*.5+.5,0.,1.)*(1.-flat_);
    col=base*(.62*ao+.62*df)+C[0]*base*.25*ao; col=mix(col,C[0]*mix(.35,.9,ao),dep*dep*.34);
    col=mix(col,C[0],city*(1.-exp(-max(t-dist,0.)*.045)));
  } else { // keep the floor visible even when the phrase is seen straight on
    float e2=el+.05*(1.-smoothstep(0.,.12,el)); ce=cos(e2); se=sin(e2); f=-vec3(st*ce,se,ct*ce); u=cross(r,f); col=room(tgt-f*dist,normalize(f*dist+(r*uv.x+u*uv.y))); }
  col=pow(clamp(col,0.,1.),vec3(1./2.2));
  return col;
}
void main(){ vec3 c=vec3(0.); int n=aa>0.?4:1;
  for(int i=0;i<n;i++){ vec2 k=n==1?vec2(0.):i==0?vec2(-.125,-.375):i==1?vec2(.375,-.125):i==2?vec2(.125,.375):vec2(-.375,.125); c+=px(gl_FragCoord.xy+k); }
  c/=float(n);
  o=vec4(c+(hash(gl_FragCoord.xy+fract(tm)*61.)-.5)*.022,1.); }`;
