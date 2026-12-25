// Continuous bedrock under the editable spires. Use the original normals
// to decide where snow can settle, then add rock detail in world space.
import * as T from '../lib/three.module.min.js'
import {graniteGLSL} from './rock-surface.js'
import {shadeShelf} from './alpine-light.js'
import {snowGrain} from './snow-grain.js'
import {powderGLSL} from './powder-surface.js'

export const mountainFloor={
  prepare(s){
    Object.assign(s.uniforms,this.maps,{dunes:{value:snowGrain()}})
    // The close contact shadow map follows the player. Fade its outer
    // texels into the stationary forest shade before they reach the edge.
    const shadow=T.ShaderChunk.shadowmap_pars_fragment
      .replace('shadowCoord.xyz /= shadowCoord.w;',`
        shadowCoord.xyz /= shadowCoord.w;
        vec2 edgeFade=abs(shadowCoord.xy-.5);
        shadowIntensity*=1.-smoothstep(.345,.497,max(edgeFade.x,edgeFade.y));`)
    s.fragmentShader=graniteGLSL+
      powderGLSL+s.fragmentShader.replace('#include <shadowmap_pars_fragment>',shadow)
    shadeShelf(s,'ground')
  },
  // The exposed walking line thaws first. Wind carries snow into
  // the scalloped edges of the soil, then up to the high granite.
  // Use the same height and layer field as the footstep surface.
  weather:`
    float thinning=smoothstep(3.7,5.39,ground.y)*(1.-smoothstep(8.16,9.31,ground.y));
    if(thinning>.001){
      vec4 fold=texture2D(dunes,p*.341);
      vec4 ridge=texture2D(dunes,vec2(p.y*.741,-p.x*.936));
      vec3 gravel=texture2D(outcrop,vec2(p.x*.89+.29*fold.a,p.y*.84-.09*ridge.a)).rgb;
      float chips=smoothstep(.11,.271,gravel.g*.81+rough*.623);
      a=mix(a,a*(.677+chips*.784)+gravel*vec3(.341,.369,.396),.79*thinning);
      turf+=vec3(.029,.036,.018)*thinning;
      float pocket=(fold.a-.47)*1.05+.446*(ridge.a-.48)+.308*(frost.g-.5);
      float crag=sin(p.x*1.2+p.y*1.76+.61*sin(p.y*4.5))*.061+.034*sin(8.19*p.x-5.86*p.y);
      float bank=1.-smoothstep(.21,.89,fade);
      float driftMass=layers.y+.135*(1.-fade)+.162*bank+crag+.896*pocket+rough*.64-.149;
      float windfall=smoothstep(.159,.364,driftMass);
      float cover=smoothstep(.24,.658,driftMass+.127*chips);
      float snowPack=mix(windfall,cover,.26+.641*fade);
      float edge=smoothstep(5.867,7.189,ground.y+bank*.451+crag+.343*pocket);
      snow=mix(snow,clamp(snowPack*edge,0.,1.),thinning);
    }
  `,
  tint:`
    vec3 faceN=normalize(inverseTransformDirection(vNormal,viewMatrix));
    // Powder accumulates in lips and hollows and exposes stone on steep faces.
    float snowShelf=(rough-.15)*.54+.091*(grain.r-.49);
    float coldSeam=smoothstep(.45,.749,grain.g*.57+grain.b*.36+rough*.87);
    float revealRock=1.-smoothstep(.47,.89,faceN.y+snowShelf-.124*coldSeam);
    vec3 graniteDetail=vec3(0.);
    if(revealRock>.001){
      Granite g=readGranite(ground,faceN);
      float variation=.55*rough+.125*grain.b+.044;
      float moss=(1.-snow)*smoothstep(.211,.475,variation+.523*g.pigment.g+.18*faceN.y);
      vec3 rock=minerals(g,variation,moss);
      float veins=smoothstep(.619,.976,faceN.y+.619*(g.pigment.g-.16)+variation*.26);
      rock=mix(rock,vec3(.59,.658,.795),veins*veins*snow);
      diffuseColor.rgb=mix(diffuseColor.rgb,rock*mix(.67,.939,ao),revealRock);
      graniteDetail=g.slope*revealRock*1.998;
    }
    // A pale wind-polished track shows between the banks. Break its edges
    // with the same grain that separates the tufts from the dry tread.
    float bed=snow*(1.-revealRock);
    float snowLane=fade*bed;
    vec3 crystalsBed=vec3(0.,0.,1.);
    if(bed>.001){
      crystalsBed=powderBed(ice,p,depth);
      vec3 velvet=vec3(.882,.904,.984)*crystalsBed.z*(.936+.083*grain.r);
      diffuseColor.rgb=mix(diffuseColor.rgb,velvet*(.78+.22*ao),bed);
    }
    diffuseColor.rgb*=mix(vec3(1.),vec3(.929,.947,.992)*(.96+.077*frost.g),snowLane);
    diffuseColor.rgb+=vec3(.043,.029,.017)*fade*(1.-snow)*(.6+grain.g);
  `,
  bump:`
    float compact=mix(.697,.492,fade);
    if(thinning>.001){
      vec2 pebble=texture2D(outcropN,p*.85).rg-.5;
      vec2 grit=texture2D(sodN,p.yx*1.43).gr-.5;
      relief=mix(relief,pebble*.965+grit*.61,thinning);
    }
    relief=mix(relief,crystalsBed.xy*compact,bed);
    normal=normalize(normal+mat3(viewMatrix)*(graniteDetail+vec3(relief.x,0.,relief.y)*(1.-revealRock)));
  `,
  shade:`
    if(bed>.001){
      vec3 n=normal*mat3(viewMatrix);
      // Cool indirect light survives the shadow cast by the low sun.
      outgoingLight*=mix(vec3(1.),vec3(1.084,1.117,1.054),bed*shelfLight);
      outgoingLight*=1.-.13*passShade*(1.-shelfLight);
      float sunlight=min(1.,reflectedLight.directDiffuse.r*2.)*shelfLight;
      // Grazing light entering the powder is filtered before it leaves.
      // Keep lavender in the troughs and ivory on the small ridges.
      vec3 direct=reflectedLight.directDiffuse;
      outgoingLight+=bed*(powderScatter(ground,n,crystalsBed,depth,sunlight)
        +direct*vec3(.364,.36,.254)*shelfLight);
      // Side lighting loses strength on its way into a shelter. Use
      // the settled snow's local sky and horizon view, not path distance.
      float opening=dot(lightVolume.rg,vec2(.69,.31));
      float sheltered=(1.-smoothstep(.083,.319,opening))*haveProbes;
      vec3 cool=mix(vec3(.98,.995,1.078),vec3(1.),sunlight);
      cool*=mix(vec3(1.),vec3(.492,.576,.781),sheltered*(.396+.604*sunlight));
      outgoingLight*=mix(vec3(1.),cool,bed*shelfLight);
      // At dusk the snow bowl is lit from the open valley. Preserve
      // the shape of powder ridges as the direct sun recedes.
      float duskFace=clamp(dot(crystalsBed.xy,normalize(vec2(-.32,1.)))*2.4,-.52,.672);
      outgoingLight+=vec3(.013,.019,.036)*duskFace*(1.-shelfLight)*bed;
      outgoingLight=max(outgoingLight,vec3(.002));
    }
    outgoingLight+=vec3(.042,.051,.058)*diffuseColor.rgb*thinning*(1.-bed);
    outgoingLight*=mix(1.,.27+.73*shade.g,(1.-grassSoil)*(1.-shelfLight*.88));
  `
}
