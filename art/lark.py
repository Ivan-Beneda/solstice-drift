"""Build the Lark solar glider and export its mesh to art/lark.glb.

Run from a fresh Blender background process, for example
blender -b --factory-startup --disable-autoexec --threads 3 --python-exit-code 1 -P art/lark.py

Each closed loft is a hand-specified cross-section series. X is span, +Y points
to the bow and Z is up. The glTF exporter converts these to Y-up and -Z forward.
"""
from collections import defaultdict
from pathlib import Path
from math import cos, sin, tau
import json
import struct
import sys

import bmesh
import bpy
from mathutils import Vector

# Label, sRGB, roughness and metalness. Emitters also drive the in-game glow.
FINISH = {
    "Shell": ("fff2ce", .38, .08),
    "Enamel": ("fffaf0", .33, .06),
    "Coral": ("ff5427", .30, .13),
    "Saffron": ("ffad2e", .38, .12),
    "Bronze": ("bd6224", .36, .51),
    "Midnight": ("182138", .45, .34),
    "Graphite": ("344763", .48, .26),
    "Silver": ("96adc0", .27, .49),
    "Glass": ("116084", .14, .40),
    "Tide": ("23ecff", .27, .09),
    "Pearl": ("e1fffd", .28, .11),
}
parts = defaultdict(list)


def loft(paint, slices):
    """Connect ordered loops and cap both ends. All cross sections are convex."""
    m = len(slices[0])
    assert len(slices) > 1 and all(len(r) == m for r in slices)
    points = [tuple(p) for ring in slices for p in ring]
    indices = [tuple(reversed(range(m))), tuple(range(len(points) - m, len(points)))]
    for off in range(0, len(points) - m, m):
        for i in range(m):
            a, b = off + i, off + (i + 1) % m
            indices.append((a, b, b + m, a + m))
    parts[paint].append((points, indices))


def pod(paint, sections, x=0, sides=12, offset=0):
    """Stations specified as longitudinal, centre height, radius X, radius Z."""
    loft(paint, [[(x + cos(tau * (i + offset) / sides) * rx, y,
                   z + sin(tau * (i + offset) / sides) * rz)
                  for i in range(sides)] for y, z, rx, rz in sections])


def wire(paint, a, b, width, sides=6, end=0):
    # Reflect the entire cross section, including the orientation of its flats.
    if a[0] < 0 and b[0] < 0:
        wire(paint, (-a[0], *a[1:]), (-b[0], *b[1:]), width, sides, end)
        vertices, _ = parts[paint][-1]
        vertices[:] = [(-x, y, z) for x, y, z in vertices]
        return
    direction = (Vector(b) - Vector(a)).normalized()
    right = direction.orthogonal().normalized()
    up = direction.cross(right)
    loft(paint, [[Vector(p) + r * (cos(tau * i / sides) * right + sin(tau * i / sides) * up)
                  for i in range(sides)] for p, r in [(a, width), (b, end or width)]])


def vane(paint, sign, sections):
    """Airfoil stations, each with a bevelled lip and a deep trailing seam."""
    rings = []
    for x, back, front, z, depth in sections:
        chord = front - back
        stations = [(0, .13), (.064, .72), (.58, 1), (.925, .66),
                    (1, 0), (.86, -.65), (.36, -.72), (.028, -.20)]
        rings.append([(x * sign, back + u * chord, z + h * depth) for u, h in stations])
    loft(paint, rings)


def fin(paint, sign, stations):
    """Sloped fore and aft edges of a raised winglet."""
    loft(paint, [[((x + w * dx) * sign, y1 + (y2 - y1) * dy, z)
                  for dx, dy in [(-.45,0),(.45,0),(1,.18),(.74,.87),
                                 (.18,1),(-.18,1),(-.74,.87),(-1,.18)]]
                 for x, y1, y2, z, w in stations])


def panel(paint, sign, corners, thick=.018):
    loft(paint, [[(x * sign, y, z + dz) for x, y, z in corners] for dz in (0, thick)])


def hull():
    # The dark belly shows as a narrow seam between the broad sun wings.
    pod("Midnight", [(-1.91,.03,.24,.14),(-1.65,.025,.59,.31),
                     (-.95,0,.80,.49),(.35,-.02,.92,.54),
                     (1.51,.02,.57,.34),(2.77,.035,.16,.115),(3.10,.06,.02,.035)])
    pod("Shell", [(-1.79,.16,.32,.115),(-1.27,.20,.64,.34),
                  (-.45,.21,.77,.41),(.83,.22,.71,.37),
                  (1.74,.175,.44,.255),(2.82,.095,.15,.13),(3.12,.08,.019,.035)])
    pod("Coral", [(1.13,.263,.514,.264),(1.72,.23,.457,.253),
                  (2.79,.13,.166,.14),(3.155,.10,.022,.035)])
    pod("Saffron", [(2.66,.19,.075,.075),(3.17,.102,.018,.036)])
    # Raised canopy sill, reflecting glass and an enamel crest wrapping its rear.
    pod("Bronze", [(-1.205,.34,.27,.11),(-.64,.42,.53,.27),
                   (.27,.44,.56,.27),(1.43,.347,.28,.11),(1.78,.30,.095,.065)])
    pod("Midnight", [(-1.11,.38,.28,.16),(-.62,.50,.54,.32),
                     (.23,.50,.56,.29),(1.42,.37,.295,.13),(1.72,.348,.09,.062)])
    pod("Glass", [(-.8,.51,.28,.27),(-.43,.54,.476,.445),
                  (.055,.55,.49,.48),(.70,.53,.43,.365),
                  (1.32,.426,.25,.188),(1.69,.363,.067,.053)], sides=16)
    pod("Enamel", [(-1.65,.31,.205,.117),(-1.26,.42,.34,.23),
                   (-.93,.55,.423,.345),(-.60,.54,.486,.402)], sides=12)
    pod("Coral", [(-1.78,.28,.145,.115),(-1.24,.55,.24,.235),
                  (-.90,.69,.22,.245),(-.58,.78,.135,.188)])
    # Centre tail aperture and its warm frame.
    for y, w, h, color in [(-1.87,.355,.215,"Graphite"),(-1.96,.28,.17,"Bronze"),
                           (-1.995,.24,.142,"Midnight"),(-2.01,.176,.09,"Tide")]:
        pod(color, [(y,.075,w,h),(y+.12,.075,w*1.04,h*1.05)], sides=8, offset=.5)
    pod("Pearl", [(-2.022,.075,.135,.044),(-2.009,.075,.136,.044)], sides=8, offset=.5)
    for side in (-1,1):
        wire("Silver", (side*.285,-1.03,.572), (side*.44,-.605,.813), .035)
        wire("Midnight", (side*.43,-.60,.83), (side*.506,.245,.691), .029)
        wire("Saffron", (side*.506,.238,.693), (side*.24,1.49,.47), .021, end=.014)
        # Gold fork at the nose.
        wire("Shell", (side*.020,2.1,.403), (side*.145,1.73,.46), .023)
        wire("Shell", (side*.026,2.48,.33), (side*.113,2.15,.391), .019)


def wing(s):
    # Split primary and secondary feathers. The void between them reads in silhouette.
    vane("Midnight", s, [(.27,-1.26,1.364,.086,.215),(.95,-1.61,1.05,.05,.255),
                         (1.66,-1.94,.37,-.012,.194),(2.38,-1.81,-.386,.025,.113),
                         (3.18,-1.69,-.88,.215,.082),(4.18,-1.745,-1.652,.705,.015)])
    vane("Shell", s, [(.57,-.904,1.53,.125,.211),(1.06,-.925,1.074,.12,.176),
                      (1.59,-1.06,.53,.116,.122),(2.69,-1.292,-.48,.17,.078),
                      (3.45,-1.45,-1.02,.394,.063),(4.14,-1.702,-1.52,.68,.038)])
    vane("Coral", s, [(1.585,-1.10,.544,.146,.119),(1.94,-1.076,.204,.166,.092),
                      (2.43,-1.24,-.26,.177,.09),(2.712,-1.30,-.491,.20,.076)])
    vane("Enamel", s, [(2.74,-1.29,-.50,.205,.079),(3.44,-1.47,-1.008,.41,.068),
                       (3.58,-1.5,-1.11,.462,.056)])
    vane("Saffron", s, [(3.58,-1.507,-1.103,.47,.057),(3.91,-1.624,-1.345,.6,.04),
                        (4.21,-1.711,-1.644,.728,.024)])
    vane("Graphite", s, [(1.95,-1.80,-1.22,-.001,.123),
                         (2.895,-1.818,-1.422,.159,.079),(3.565,-1.69,-1.51,.356,.025)])
    vane("Coral", s, [(1.87,-2.36,-1.896,-.058,.09),(2.08,-2.39,-1.896,.02,.082),
                      (2.71,-2.136,-1.85,.126,.069),(3.32,-1.859,-1.794,.286,.034)])
    vane("Shell", s, [(1.945,-2.915,-2.465,-.054,.062),(2.16,-2.72,-2.48,.044,.063),
                      (2.69,-2.274,-2.205,.143,.024)])
    # Recessed fins and pale chevrons in the primary feather.
    for i in range(4):
        x = 1.94 + i * .118
        y = -.854 - i * .07
        z = .262 + i * .002
        panel("Bronze", s, [(x,y,z),(x+.051,y-.013,z),
                            (x+.153,y+.35,z),(x+.085,y+.361,z)], .012)
    for i in range(2):
        x = 2.93 + i * .16
        y = -.825 - i * .111
        z = .352 + i * .049
        panel("Coral", s, [(x,y,z),(x+.071,y-.056,z+.023),
                           (x+.082,y-.437,z+.014),(x+.018,y-.396,z-.012)])
    wire("Tide", (s*2.15,-1.835,.027), (s*2.88,-1.849,.16), .027, end=.021)
    wire("Pearl", (s*2.91,-1.846,.172), (s*3.53,-1.71,.351), .019, end=.010)
    wire("Silver", (s*3.20,-.829,.379), (s*4.116,-1.50,.699), .024, end=.011)
    # Upturned end cap and navigation light.
    fin("Coral", s, [(3.78,-1.69,-1.289,.536,.076),
                     (4.19,-1.87,-1.56,.84,.061),(4.52,-2.005,-1.97,1.19,.013)])
    wire("Tide", (s*4.29,-1.918,.957), (s*4.51,-2.022,1.18), .035, end=.021)


def oculus(s):
    # Two wing-root turbines. Layered sleeves reveal the luminous iris at the back.
    x = s * 1.31
    pod("Graphite", [(-2.24,.065,.431,.41),(-1.88,.07,.527,.47),
                     (-.615,.065,.525,.39),(.55,.08,.341,.30),(.935,.09,.035,.091)], x)
    pod("Shell", [(-1.71,.11,.52,.467),(-.87,.11,.541,.494),
                  (.16,.13,.435,.352),(.82,.11,.206,.183),(1.11,.12,.073,.064)], x)
    pod("Coral", [(-1.627,.292,.445,.358),(-.973,.286,.505,.382),
                  (.056,.237,.399,.281),(.587,.21,.259,.161)], x)
    for i in range(3):
        y = -1.835 - .15 * i
        pod("Midnight", [(y,.075,.51-i*.022,.477-i*.026),
                         (y+.115,.075,.523-i*.022,.493-i*.026)], x, 12, .5)
    for i in range(12):
        t = i * tau / 12
        wire("Silver", (x + .438*cos(t),-2.27,.065+.414*sin(t)),
             (x + .512*cos(t),-1.742,.074+.48*sin(t)), .033, 6, .042)
    pod("Bronze", [(-2.376,.065,.442,.42),(-2.305,.065,.48,.453),
                   (-2.23,.065,.45,.43)], x, 16)
    for y, r, color in [(-2.385,.391,"Midnight"),(-2.397,.326,"Tide"),
                        (-2.41,.245,"Pearl"),(-2.42,.146,"Tide"),(-2.435,.102,"Pearl")]:
        pod(color, [(y,.065,r,r*.936),(y+.064,.065,r+.015,r*.936+.015)], x, 16)
    fin("Midnight", s, [(1.27,-1.70,-.06,.356,.136),(1.38,-1.66,-.28,.644,.144),
                         (1.54,-2.28,-1.32,1.012,.069)])
    fin("Shell", s, [(1.36,-1.645,-.294,.629,.129),(1.58,-2.273,-1.263,1.026,.091),
                      (1.754,-2.66,-2.13,1.378,.046)])
    fin("Saffron", s, [(1.734,-2.625,-2.045,1.342,.054),(1.82,-2.793,-2.53,1.51,.034)])
    fin("Coral", s, [(1.787,-2.742,-2.402,1.463,.043),(1.875,-2.916,-2.875,1.624,.013)])
    wire("Tide", (s*1.362,-1.69,.684), (s*1.733,-2.691,1.357), .024, 6, .018)
    # Segmented inner ribs and sun-coloured fillet bridging wing to hull.
    for i in range(5):
        y = -.39 - i*.215
        wire("Silver", (s*.52,y,.263), (s*.976,y-.123,.279), .049)
    fin("Saffron", s, [(.702,-1.235,.664,.191,.112),
                        (.747,-.884,.384,.428,.071),(.793,-.993,-.361,.496,.046)])


def linear(hex_colour):
    def channel(at):
        v = int(hex_colour[at:at+2], 16) / 255
        return v / 12.92 if v <= .04045 else ((v + .055) / 1.055) ** 2.4
    return tuple(channel(i) for i in (0,2,4)) + (1.0,)


def realize(label, source, scene):
    # Merge each finish, preserving crisp normals at the detailed bevel edges.
    vertices, faces = [], []
    for points, indices in source:
        offset = len(vertices)
        vertices.extend(points)
        faces.extend(tuple(offset + i for i in face) for face in indices)
    mesh = bpy.data.meshes.new(label)
    mesh.from_pydata(vertices, [], faces)
    assert not mesh.validate(), label
    builder = bmesh.new()
    builder.from_mesh(mesh)
    assert all(e.is_manifold for e in builder.edges), label
    bmesh.ops.recalc_face_normals(builder, faces=list(builder.faces))
    bmesh.ops.triangulate(builder, faces=list(builder.faces))
    builder.to_mesh(mesh)
    builder.free()
    mesh.update()
    paint = bpy.data.materials.new(label)
    colour, rough, metallic = FINISH[label]
    paint.diffuse_color = linear(colour)
    if paint.node_tree is None:
        paint.use_nodes = True
    node = next(n for n in paint.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
    node.inputs['Base Color'].default_value = paint.diffuse_color
    node.inputs['Roughness'].default_value = rough
    node.inputs['Metallic'].default_value = metallic
    if label in ("Tide", "Pearl"):
        node.inputs['Emission Color'].default_value = paint.diffuse_color
        node.inputs['Emission Strength'].default_value = .85
    mesh.materials.append(paint)
    obj = bpy.data.objects.new(label, mesh)
    scene.collection.objects.link(obj)
    obj.select_set(True)
    return len(mesh.loop_triangles)


def main():
    if not (bpy.app.background and not bpy.data.filepath and "--factory-startup" in sys.argv):
        raise RuntimeError("Run only in a fresh background session with --factory-startup")
    scene = bpy.data.scenes.new("Lark")
    bpy.context.window.scene = scene
    hull()
    for side in (-1, 1):
        wing(side)
        oculus(side)
    assert set(parts) == set(FINISH)
    count = sum(realize(label, pieces, scene) for label, pieces in sorted(parts.items()))
    print("Lark glider", count, "triangles", sum(map(len,parts.values())), "pieces")
    assert 4000 < count < 15000
    path = Path(__file__).with_suffix('.glb')
    result = bpy.ops.export_scene.gltf(
        filepath=str(path), export_format='GLB', use_selection=True, check_existing=False,
        export_yup=True, export_animations=False, export_texcoords=False, use_active_scene=True,
        export_normals=True, export_copyright="Solstice Drift")
    blob = path.read_bytes()
    assert "FINISHED" in result and len(blob) < 1500000
    assert struct.unpack_from("<4sII", blob) == (b"glTF", 2, len(blob))
    document = json.loads(blob[20:20+struct.unpack_from("<I",blob,12)[0]])
    assert len(document["meshes"]) == len(FINISH)
    assert sum(document["accessors"][p["indices"]]["count"] for m in document["meshes"]
               for p in m["primitives"]) == 3 * count
    print("Verified", path.name, len(blob), "bytes")


if __name__ == '__main__':
    main()
