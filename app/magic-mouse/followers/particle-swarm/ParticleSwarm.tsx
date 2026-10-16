'use client';

import {   useFBO } from "@react-three/drei";
import {  useFrame, extend, createPortal } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import * as THREE from "three";
import { useSphereSurfacePositions } from "./useSphereSurfacePositions";

const fragmentShader = `
void main() {
  vec3 color = vec3(0.34, 0.53, 0.96);
  gl_FragColor = vec4(color, 1.0);
}
`;

const vertexShader = `
uniform sampler2D uPositions;
uniform float uTime;

void main() {
  vec3 pos = texture2D(uPositions, position.xy).xyz;

  vec4 modelPosition = modelMatrix * vec4(pos, 1.0);
  vec4 viewPosition = viewMatrix * modelPosition;
  vec4 projectedPosition = projectionMatrix * viewPosition;

  gl_Position = projectedPosition;

  gl_PointSize = 3.0;
  // Size attenuation;
  gl_PointSize *= step(1.0 - (1.0/64.0), position.x) + 0.5;
}
`;

const simulationFragmentShader = `
uniform sampler2D positions;
uniform float uTime;
uniform float uFrequency;

varying vec2 vUv;


// Source: https://github.com/drcmda/glsl-curl-noise2
// and: https://github.com/guoweish/glsl-noise-simplex/blob/master/3d.glsl

//
// Description : Array and textureless GLSL 2D/3D/4D simplex
//               noise functions.
//      Author : Ian McEwan, Ashima Arts.
//  Maintainer : ijm
//     Lastmod : 20110822 (ijm)
//     License : Copyright (C) 2011 Ashima Arts. All rights reserved.
//               Distributed under the MIT License. See LICENSE file.
//               https://github.com/ashima/webgl-noise
//

vec3 mod289(vec3 x) {
  return x - floor(x * (1.0 / 289.0)) * 289.0;
}

vec4 mod289(vec4 x) {
  return x - floor(x * (1.0 / 289.0)) * 289.0;
}

vec4 permute(vec4 x) {
     return mod289(((x*34.0)+1.0)*x);
}

vec4 taylorInvSqrt(vec4 r)
{
  return 1.79284291400159 - 0.85373472095314 * r;
}

float snoise(vec3 v)
  {
  const vec2  C = vec2(1.0/6.0, 1.0/3.0) ;
  const vec4  D = vec4(0.0, 0.5, 1.0, 2.0);

// First corner
  vec3 i  = floor(v + dot(v, C.yyy) );
  vec3 x0 =   v - i + dot(i, C.xxx) ;

// Other corners
  vec3 g = step(x0.yzx, x0.xyz);
  vec3 l = 1.0 - g;
  vec3 i1 = min( g.xyz, l.zxy );
  vec3 i2 = max( g.xyz, l.zxy );

  //   x0 = x0 - 0.0 + 0.0 * C.xxx;
  //   x1 = x0 - i1  + 1.0 * C.xxx;
  //   x2 = x0 - i2  + 2.0 * C.xxx;
  //   x3 = x0 - 1.0 + 3.0 * C.xxx;
  vec3 x1 = x0 - i1 + C.xxx;
  vec3 x2 = x0 - i2 + C.yyy; // 2.0*C.x = 1/3 = C.y
  vec3 x3 = x0 - D.yyy;      // -1.0+3.0*C.x = -0.5 = -D.y

// Permutations
  i = mod289(i);
  vec4 p = permute( permute( permute(
             i.z + vec4(0.0, i1.z, i2.z, 1.0 ))
           + i.y + vec4(0.0, i1.y, i2.y, 1.0 ))
           + i.x + vec4(0.0, i1.x, i2.x, 1.0 ));

// Gradients: 7x7 points over a square, mapped onto an octahedron.
// The ring size 17*17 = 289 is close to a multiple of 49 (49*6 = 294)
  float n_ = 0.142857142857; // 1.0/7.0
  vec3  ns = n_ * D.wyz - D.xzx;

  vec4 j = p - 49.0 * floor(p * ns.z * ns.z);  //  mod(p,7*7)

  vec4 x_ = floor(j * ns.z);
  vec4 y_ = floor(j - 7.0 * x_ );    // mod(j,N)

  vec4 x = x_ *ns.x + ns.yyyy;
  vec4 y = y_ *ns.x + ns.yyyy;
  vec4 h = 1.0 - abs(x) - abs(y);

  vec4 b0 = vec4( x.xy, y.xy );
  vec4 b1 = vec4( x.zw, y.zw );

  //vec4 s0 = vec4(lessThan(b0,0.0))*2.0 - 1.0;
  //vec4 s1 = vec4(lessThan(b1,0.0))*2.0 - 1.0;
  vec4 s0 = floor(b0)*2.0 + 1.0;
  vec4 s1 = floor(b1)*2.0 + 1.0;
  vec4 sh = -step(h, vec4(0.0));

  vec4 a0 = b0.xzyw + s0.xzyw*sh.xxyy ;
  vec4 a1 = b1.xzyw + s1.xzyw*sh.zzww ;

  vec3 p0 = vec3(a0.xy,h.x);
  vec3 p1 = vec3(a0.zw,h.y);
  vec3 p2 = vec3(a1.xy,h.z);
  vec3 p3 = vec3(a1.zw,h.w);

//Normalise gradients
  vec4 norm = taylorInvSqrt(vec4(dot(p0,p0), dot(p1,p1), dot(p2, p2), dot(p3,p3)));
  p0 *= norm.x;
  p1 *= norm.y;
  p2 *= norm.z;
  p3 *= norm.w;

// Mix final noise value
  vec4 m = max(0.6 - vec4(dot(x0,x0), dot(x1,x1), dot(x2,x2), dot(x3,x3)), 0.0);
  m = m * m;
  return 42.0 * dot( m*m, vec4( dot(p0,x0), dot(p1,x1),
                                dot(p2,x2), dot(p3,x3) ) );
  }


vec3 snoiseVec3( vec3 x ){

  float s  = snoise(vec3( x ));
  float s1 = snoise(vec3( x.y - 19.1 , x.z + 33.4 , x.x + 47.2 ));
  float s2 = snoise(vec3( x.z + 74.2 , x.x - 124.5 , x.y + 99.4 ));
  vec3 c = vec3( s , s1 , s2 );
  return c;

}


vec3 curlNoise( vec3 p ){
  
  const float e = .1;
  vec3 dx = vec3( e   , 0.0 , 0.0 );
  vec3 dy = vec3( 0.0 , e   , 0.0 );
  vec3 dz = vec3( 0.0 , 0.0 , e   );

  vec3 p_x0 = snoiseVec3( p - dx );
  vec3 p_x1 = snoiseVec3( p + dx );
  vec3 p_y0 = snoiseVec3( p - dy );
  vec3 p_y1 = snoiseVec3( p + dy );
  vec3 p_z0 = snoiseVec3( p - dz );
  vec3 p_z1 = snoiseVec3( p + dz );

  float x = p_y1.z - p_y0.z - p_z1.y + p_z0.y;
  float y = p_z1.x - p_z0.x - p_x1.z + p_x0.z;
  float z = p_x1.y - p_x0.y - p_y1.x + p_y0.x;

  const float divisor = 1.0 / ( 2.0 * e );
  return normalize( vec3( x , y , z ) * divisor );

}

vec3 rotateAroundAxis(vec3 v, vec3 axis, float angle) {
    float cosA = cos(angle);
    float sinA = sin(angle);

    return v * cosA +
           cross(axis, v) * sinA +
           axis * dot(axis, v) * (1.0 - cosA);
}

// void main() {
//   vec3 pos = texture2D(positions, vUv).rgb;
// //   vec3 curlPos = texture2D(positions, vUv).rgb;

// //   pos = curlNoise(pos * uFrequency + uTime * 0.1);
// //   curlPos = curlNoise(curlPos * uFrequency + uTime * 0.1);
// //   curlPos += curlNoise(curlPos * uFrequency * 2.0) * 0.5;

//   gl_FragColor = vec4(pos, 1.0);
// }

uniform sampler2D orbitData;
uniform vec3 uMouse;

// void main() {
//   vec3 pos = texture2D(positions, vUv).rgb;

//   vec4 orbit = texture2D(orbitData, vUv);
//   vec3 axis = normalize(orbit.xyz);
//   float speed = orbit.w;

//   float angle = uTime * speed;

//   // 🔥 rotate position around axis
//   pos = rotateAroundAxis(pos, axis, angle);

//   gl_FragColor = vec4(pos, 1.0);
// }


void main() {
  vec3 pos = texture2D(positions, vUv).rgb;

  vec4 orbit = texture2D(orbitData, vUv);
  vec3 axis = normalize(orbit.xyz);
  float speed = orbit.w;

  float angle = uTime * speed;

  // 🔥 move into local space of the center
  vec3 local = pos - uMouse;

  // 🔥 rotate locally
  local = rotateAroundAxis(local, axis, angle);

  // 🔥 move back to world space
  pos = uMouse + local;

  gl_FragColor = vec4(pos, 1.0);
}
`;

const simulationVertexShader = `

varying vec2 vUv;

void main() {
  vUv = uv;

  vec4 modelPosition = modelMatrix * vec4(position, 1.0);
  vec4 viewPosition = viewMatrix * modelPosition;
  vec4 projectedPosition = projectionMatrix * viewPosition;

  gl_Position = projectedPosition;
}
`;

// import simulationVertexShader from '!!raw-loader!./simulationVertexShader.glsl';
// import simulationFragmentShader from '!!raw-loader!./simulationFragmentShader.glsl';

 

class SimulationMaterial extends THREE.ShaderMaterial {
    constructor(size:any) {
        const orbitData = new Float32Array(size * size * 4);

        for (let i = 0; i < size * size; i++) {
            const i4 = i * 4;

            // random normalized axis
            const axis = new THREE.Vector3(
                // Math.random() * 2 - 1,
                // Math.random() * 2 - 1,
                0,
                1,
                0,

            ).normalize();

            orbitData[i4 + 0] = axis.x;
            orbitData[i4 + 1] = axis.y;
            orbitData[i4 + 2] = axis.z;

            // speed
            orbitData[i4 + 3] = 0.5 + Math.random() * 1.5;
        }

        const orbitTexture = new THREE.DataTexture(
            orbitData,
            size,
            size,
            THREE.RGBAFormat,
            THREE.FloatType
        );
        orbitTexture.needsUpdate = true;

        const positionsTexture = new THREE.DataTexture(
            useSphereSurfacePositions(0.25, size), // radius, count
            size,
            size,
            THREE.RGBAFormat,
            THREE.FloatType
        );
        positionsTexture.needsUpdate = true;

        const simulationUniforms = {
            positions: { value: positionsTexture },
            uFrequency: { value: 0.25 },
            uTime: { value: 0 },
            orbitData: { value: orbitTexture },
            uMouse: { value: new THREE.Vector3() },
        };

        super({
            uniforms: simulationUniforms,
            vertexShader: simulationVertexShader,
            fragmentShader: simulationFragmentShader,
        });
    }
}


extend({ SimulationMaterial: SimulationMaterial });

export const ParticleSwarm = ({
    radius = 0.025,
    size = 128,
}) => {

    const points:any = useRef(null);
    const simulationMaterialRef:any = useRef(null);

    const scene = new THREE.Scene();
    const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 1 / Math.pow(2, 53), 1);
    const positions = new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, -1, 0, 1, 1, 0, -1, 1, 0]);
    const uvs = new Float32Array([
        0, 0,  // bottom-left
        1, 0,  // bottom-right
        1, 1,  // top-right
        0, 0,  // bottom-left
        1, 1,  // top-right
        0, 1   // top-left
    ]);

    const renderTarget = useFBO(size, size, {
        minFilter: THREE.NearestFilter,
        magFilter: THREE.NearestFilter,
        format: THREE.RGBAFormat,
        stencilBuffer: false,
        type: THREE.FloatType,
    });

    const particlesPosition = useMemo(() => {
        const length = size * size;
        const particles = new Float32Array(length * 3);
        for (let i = 0; i < length; i++) {
            let i3 = i * 3;
            particles[i3 + 0] = (i % size) / size;
            particles[i3 + 1] = i / size / size;
        }
        return particles;
    }, [size]);

    const uniforms = useMemo(() => ({
        uPositions: {
            value: null,
        },
        uTime: {
            value: 0,
        },
        uMouse: {
            value: new THREE.Vector3(),
        },
    }), [])

    useFrame((state) => {
        const { gl, clock, pointer } = state;
console.log(pointer);
        gl.setRenderTarget(renderTarget);
        gl.clear();
        gl.render(scene, camera);
        gl.setRenderTarget(null);

        if (simulationMaterialRef.current && points.current && renderTarget.texture && points.current.material) {
        points.current.material.uniforms.uPositions.value = renderTarget.texture;

        simulationMaterialRef.current.uniforms.uTime.value = clock.elapsedTime;
        simulationMaterialRef.current.uniforms.uMouse.value = new THREE.Vector3(pointer.x, pointer.y, 0);
        }
    });

    return false;

    return (
        <>
        {/* <mesh>
            <sphereGeometry args={[.1, 16, 16]} />
            <meshBasicMaterial color="#f2f3f3" />
        </mesh> */}
            {createPortal(
                <mesh>
                    {/* <simulationMaterial ref={simulationMaterialRef} args={[size]} /> */}
                    <bufferGeometry>
                        {/* <bufferAttribute
                            attach="attributes-position"
                            count={positions.length / 3}
                            array={positions}
                            itemSize={3}
                        /> */}
                        {/* <bufferAttribute
                            attach="attributes-uv"
                            count={uvs.length / 2}
                            array={uvs}
                            itemSize={2}
                        /> */}
                    </bufferGeometry>
                </mesh>,
                scene
            )}
            <points ref={points}>
                <bufferGeometry>
                    {/* <bufferAttribute
                        attach="attributes-position"
                        count={particlesPosition.length / 3}
                        array={particlesPosition}
                        itemSize={3}
                    /> */}
                </bufferGeometry>
                <shaderMaterial
                    blending={THREE.AdditiveBlending}
                    depthWrite={false}
                    fragmentShader={fragmentShader}
                    vertexShader={vertexShader}
                    uniforms={uniforms}
                />
            </points>
        </>
    );
};
 