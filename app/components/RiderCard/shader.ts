// The card, seen in perspective and lit by one lamp. Every pixel looks along its own line at the card,
// so the preview, the picture and every frame of the video come out of the same drawing.
//
// The foil is a diffraction grating: grooves about 2 µm apart that split white light into its colors.
// Which color reaches the eye depends on the angles of the light and the eye across the grooves, so it
// changes as either one moves. The grooves follow the rider's own liquid pattern.
//
// Lengths are in card units: 1000 is the width of the card. x is right, y down, z toward the eye.

export const CARD_SHADER = `#version 300 es
precision highp float;

const float PI = 3.14159265;
const vec2 HALF = vec2(500.0, 700.0);
const float CORNER = 58.0;
const float FRAME = 28.0;
const float EYE = 3200.0;    // How far away the eye is.
const float LAMP = 1300.0;   // And the lamp.
const float PHOTO_DEPTH = 130.0; // The photo sits this far behind the card.
const float ROOM_DEPTH = 312.75; // The bike stands in a room cut into the card, 9 squares deep.
const float ROOM_SQUARE = 34.75; // Its walls are graph paper, like the bike's box on their profile.
const float ROOM_EYE = 450.0;    // Seen from closer than the card is, so the walls show when it faces you.
const float ROOM_HORIZON = 60.0; // And from above the middle, so there's more floor than ceiling.
const float BIKE_DEPTH = 150.0;  // How far back the bike stands.
const float BIKE_SCALE = 1.1;    // Makes up for some of what it loses by being back there.
const float ENGRAVING = 17.0;    // From one engraved line to the next.
const float CHECK = 14.0;        // The frame is two checks wide.

uniform vec2 uSize;     // The canvas, in pixels.
uniform vec2 uStage;    // The picture, in card units.
uniform vec2 uCenter;   // The middle of the card in it.
uniform mat3 uTurn;     // Card to world.
uniform float uLift;
uniform vec2 uLight;    // Where the lamp's reflection should land.
uniform float uShine;
uniform vec4 uPhotoBox; // Left, top, width, height, from the card's top left.
uniform vec4 uBikeBox;
uniform vec2 uBikeSize; // In art pixels. 0 until it loads.
uniform float uBikeFloor; // Where the floor under it is in its picture, from the top.
uniform vec3 uRoom;     // The color of the lines on its walls. Black when they have no 3D bike.
uniform vec4 uWhirls[4]; // x, y, turn, reach
uniform float uSlope;
uniform sampler2D uBackdrop;
uniform sampler2D uFront;
uniform sampler2D uBack;
uniform sampler2D uFrontMask; // r: raised foil, g: engraved foil, b: a window onto the photo
uniform sampler2D uBackMask;
uniform sampler2D uPhoto;
uniform sampler2D uBike;
out vec4 outColor;

float roundBox(vec2 p, vec2 corner, float radius) {
  vec2 d = abs(p) - corner + radius;
  return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0) - radius;
}

float bump(float x, float middle, float width) {
  float d = (x - middle) / width;
  return exp(-0.5 * d * d);
}

/** One wavelength, in nm, as linear RGB. */
vec3 spectrum(float nm) {
  return vec3(
    bump(nm, 608.0, 36.0) + 0.32 * bump(nm, 425.0, 20.0),
    0.92 * bump(nm, 542.0, 34.0),
    1.05 * bump(nm, 456.0, 27.0));
}

/** What grooves running across the direction "across" send to the eye. */
vec3 rainbow(vec2 bounce, vec2 across, float pitch) {
  float along = dot(bounce, vec2(-across.y, across.x));
  float focus = exp(-along * along / (2.0 * 0.15 * 0.15));
  float path = abs(dot(bounce, across)) * pitch;
  return focus * (spectrum(path) + 0.65 * spectrum(path / 2.0) + 0.35 * spectrum(path / 3.0));
}

/** How far across the liquid stripes a point is. Undoes the whirls of liquidPath.ts, last one first. */
float stripe(vec2 p) {
  for (int i = 3; i >= 0; i--) {
    vec2 d = p - uWhirls[i].xy;
    float angle = -uWhirls[i].z * exp(-dot(d, d) / (uWhirls[i].w * uWhirls[i].w));
    float s = sin(angle), c = cos(angle);
    p = uWhirls[i].xy + vec2(c * d.x - s * d.y, s * d.x + c * d.y);
  }
  return dot(p - HALF, vec2(-sin(uSlope), cos(uSlope)));
}

/** Where a line of sight ends up in the bike's room: across and down from its middle, and how deep. */
vec3 intoRoom(vec2 from, vec2 heading) {
  vec2 side = mix(vec2(-1.0), vec2(1.0), step(0.0, heading));
  vec2 walls = (uBikeBox.zw * 0.5 - from * side) / max(abs(heading), 1e-5);
  float depth = min(ROOM_DEPTH, min(walls.x, walls.y));
  return vec3(from + heading * depth, depth);
}

/** The graph paper on the walls, darker toward the back. */
vec3 roomWall(vec3 spot, vec3 blur) {
  vec3 square = (spot + vec3(uBikeBox.zw * 0.5, 0.0)) / ROOM_SQUARE;
  vec3 soft = clamp(blur / ROOM_SQUARE, 1e-4, 1.0);
  vec3 away = abs(fract(square - 0.5) - 0.5);
  vec3 line = clamp(0.5 + (0.045 - away) / soft, 0.0, 1.0);
  // Where the squares get too fine for the pixels, an even tone instead of noise.
  line = mix(line, vec3(0.09), smoothstep(0.3, 0.8, soft));
  // A wall is flat, so it only has the lines of the other two directions.
  vec3 edge = vec3(uBikeBox.zw * 0.5, ROOM_DEPTH) - vec3(abs(spot.xy), spot.z);
  if (edge.z <= min(edge.x, edge.y)) line.z = 0.0;
  else if (edge.x < edge.y) line.x = 0.0;
  else line.y = 0.0;
  return uRoom * max(line.x, max(line.y, line.z)) * mix(1.0, 0.4, spot.z / ROOM_DEPTH);
}

vec3 toLinear(vec3 c) {
  return mix(c / 12.92, pow((c + 0.055) / 1.055, vec3(2.4)), step(0.04045, c));
}

vec3 toScreen(vec3 c) {
  // Highlights ease off toward white instead of clipping to a flat color.
  c = min(c, 0.8) + 0.2 * (1.0 - exp(-max(c - 0.8, 0.0) / 0.2));
  return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
}

void main() {
  vec2 pixel = vec2(gl_FragCoord.x, uSize.y - gl_FragCoord.y) / uSize;
  vec2 spot = pixel * uStage - uCenter;

  // Into the card's own space, where it lies flat at z = 0.
  vec3 middle = vec3(0.0, 0.0, uLift);
  vec3 eye = (vec3(0.0, 0.0, EYE) - middle) * uTurn;
  vec3 look = (vec3(spot, 0.0) - vec3(0.0, 0.0, EYE)) * uTurn;
  vec3 lamp = (vec3(uLight * (1.0 + LAMP / EYE), LAMP) - middle) * uTurn;
  float reach = -eye.z / look.z;
  vec2 p = eye.xy + look.xy * reach;
  bool back = eye.z < 0.0;
  if (back) {
    p.x = -p.x;
    eye.xz = -eye.xz;
    lamp.xz = -lamp.xz;
  }

  vec2 dx = dFdx(p), dy = dFdy(p);
  float grain = max(length(dx), length(dy)); // Card units to a pixel.
  float edge = roundBox(p, HALF, CORNER);
  float card = reach > 0.0 ? clamp(0.5 - edge / grain, 0.0, 1.0) : 0.0;

  // How much further things below the surface seem to move than when the card faces you.
  vec2 slant = (eye.xy - p) / eye.z + p / EYE;
  vec2 inRoom = p + HALF - uBikeBox.xy - uBikeBox.zw * 0.5;
  vec2 heading = (inRoom + vec2(0.0, ROOM_HORIZON)) / ROOM_EYE - slant;
  vec3 wall = intoRoom(inRoom, heading);
  vec3 wallBlur = fwidth(wall);

  vec2 under = spot - vec2(0.0, 26.0 + uLift * 0.6);
  under.x /= max(abs(uTurn[0][0]), 0.05);
  float shadow = 0.75 * smoothstep(70.0, -50.0, roundBox(under, HALF, CORNER));
  vec3 color = texture(uBackdrop, pixel).rgb * (1.0 - shadow);

  if (card > 0.0) {
    vec2 at = p + HALF;
    vec2 size = HALF * 2.0;
    vec2 uv = at / size, ux = dx / size * 0.7, uy = dy / size * 0.7;
    vec3 mask = back ? textureGrad(uBackMask, uv, ux, uy).rgb : textureGrad(uFrontMask, uv, ux, uy).rgb;
    vec3 print = back ? textureGrad(uBack, uv, ux, uy).rgb : textureGrad(uFront, uv, ux, uy).rgb;

    if (!back) {
      vec2 behind = (at - slant * PHOTO_DEPTH - uPhotoBox.xy) / uPhotoBox.zw;
      print = mix(print, textureGrad(uPhoto, behind, dx / uPhotoBox.zw * 0.7, dy / uPhotoBox.zw * 0.7).rgb, mask.b);

      vec2 roomHalf = uBikeBox.zw * 0.5;
      if (dot(uRoom, uRoom) > 0.0 && abs(inRoom.x) < roomHalf.x && abs(inRoom.y) < roomHalf.y) {
        print = roomWall(wall, wallBlur);

        // The bike is a flat picture standing up in the room, with the floor it's on lined up with the room's.
        vec2 there = inRoom + heading * BIKE_DEPTH;
        vec2 bikeSize = uBikeBox.zw * BIKE_SCALE;
        vec2 onBike = vec2(there.x, there.y - roomHalf.y) / bikeSize + vec2(0.5, uBikeFloor);
        if (uBikeSize.x > 0.0 && onBike == clamp(onBike, 0.0, 1.0)) {
          // Square art pixels with clean edges at any size.
          vec2 texel = onBike * uBikeSize;
          vec2 soft = max(vec2(grain * (1.0 + BIKE_DEPTH / ROOM_EYE)) * uBikeSize / bikeSize, 1e-4);
          vec2 seam = floor(texel + 0.5);
          texel = seam + clamp((texel - seam) / soft, -0.5, 0.5);
          vec4 bike = textureLod(uBike, texel / uBikeSize, 0.0);
          print = mix(print, toLinear(bike.rgb / max(bike.a, 1e-3)), bike.a);
        }
      }
    }

    // Letters are pressed up out of the card, so their edges lean. A blurry copy of them is slope enough.
    float step_ = 5.0;
    float lod = 2.6;
    vec2 sx = vec2(step_, 0.0) / size, sy = vec2(0.0, step_) / size;
    vec2 slope = back
      ? vec2(textureLod(uBackMask, uv + sx, lod).r - textureLod(uBackMask, uv - sx, lod).r,
             textureLod(uBackMask, uv + sy, lod).r - textureLod(uBackMask, uv - sy, lod).r)
      : vec2(textureLod(uFrontMask, uv + sx, lod).r - textureLod(uFrontMask, uv - sx, lod).r,
             textureLod(uFrontMask, uv + sy, lod).r - textureLod(uFrontMask, uv - sy, lod).r);

    vec3 toEye = normalize(eye - vec3(p, 0.0));
    vec3 toLamp = normalize(lamp - vec3(p, 0.0));
    vec3 both = toEye + toLamp;
    vec3 normal = normalize(vec3(-slope * 0.22, 1.0));
    vec2 flat_ = both.xy;
    vec2 leaning = (both - dot(both, normal) * normal).xy;

    // The engraved lines, and the way across them.
    float here = stripe(at);
    vec2 across = vec2(stripe(at + vec2(1.0, 0.0)), stripe(at + vec2(0.0, 1.0))) - here;
    float steep = max(length(across), 1e-4);
    across /= steep;
    float wave = abs(fract(here / ENGRAVING) - 0.5) * ENGRAVING / steep;
    float line = 1.0 - smoothstep(-0.5, 0.5, (wave - 0.24 * ENGRAVING / steep) / grain);
    // Where the lines get too fine for the pixels, an even tone instead of noise.
    line = mix(line, 0.48, smoothstep(0.25, 0.6, grain * steep / ENGRAVING));

    float pool = exp(-dot(p - lamp.xy / (1.0 + LAMP / EYE), p - lamp.xy / (1.0 + LAMP / EYE)) / (2.0 * 480.0 * 480.0));
    float glint = exp(-dot(flat_, flat_) / (2.0 * 0.07 * 0.07));
    float glintUp = exp(-dot(leaning, leaning) / (2.0 * 0.09 * 0.09));

    vec3 engraved = rainbow(flat_, across, 1750.0) * 1.15 + glint * 0.3;
    vec3 raised = rainbow(leaning, across, 1500.0) * 1.1 + glintUp * 0.8;
    vec3 foil = engraved * mask.g * mix(0.22, 1.0, line) + raised * mask.r;

    // The frame is foil too: a checkered flag whose checks take turns catching the light.
    float inner = roundBox(p, HALF - FRAME, 0.0);
    float frame = clamp(0.5 + inner / grain, 0.0, 1.0);
    if (frame > 0.0) {
      vec2 check = floor(at / CHECK);
      float odd = mod(check.x + check.y, 2.0);
      vec2 groove = odd > 0.5 ? vec2(0.7071, 0.7071) : vec2(0.7071, -0.7071);
      vec3 flag = rainbow(flat_, groove, 1500.0) * 1.2 + glint * 0.5 + 0.10 * (odd - 0.5);
      foil = mix(foil, flag, frame);
    }

    // The room goes dark around the lamp, which is what lets the foil stand out.
    vec3 lit = print * mix(1.0, 0.46 + 0.62 * pool, uShine);
    lit += foil * uShine * (0.35 + 0.75 * pool);
    color = mix(color, max(lit, 0.0), card);
  }
  outColor = vec4(toScreen(color), 1.0);
}`
