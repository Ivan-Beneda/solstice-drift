"""Build the moving dial at the end of the waterway, in Blender 5.3.

Launch in a fresh background session, for example
blender -b --factory-startup --disable-autoexec --threads 3 --python-exit-code 1 -P art/aureole.py

The front of the instrument points along -Y in Blender, or +Z in the game.
"""
from collections import defaultdict
from math import cos, sin, tau
from pathlib import Path
import json
import struct
import sys
import bmesh
import bpy


palette = {
    'Bronze': ('96512f', .43, .47),
    'Gold': ('ffb847', .32, .56),
    'Ceramic': ('fff4c2', .43, .08),
    'Midnight': ('22263f', .51, .19),
    'Tide': ('32edeb', .26, .08),
    'Pearl': ('e4fff4', .27, .10),
}
surfaces = defaultdict(list)


def sweep(label, a, end, profile, cuts=1):
    """Sweep a radial-depth outline through one subdivision of the dial."""
    count = len(profile)
    v = []
    for i in range(cuts + 1):
        angle = a + i * (end - a) / cuts
        for radius, front in profile:
            v.append((radius * cos(angle), -front, radius * sin(angle)))
    faces = [list(range(count))[::-1], list(range(count * cuts, len(v)))]
    for i in range(cuts):
        for j in range(count):
            u = i * count + j
            w = i * count + (j + 1) % count
            faces.append([u, w, w + count, u + count])
    surfaces[label].append((v, faces))


def band(label, a, end, low, high, depth, width=.018, cuts=1):
    sweep(label, a, end, [(low, depth-width), (high, depth-width),
                          (high, depth), (low, depth)], cuts)


def enamel(label, a, end, low, high, depth, bevel, cuts=1):
    sweep(label, a, end, [(low, -.049), (high, -.049), (high, depth-bevel),
                          (high-bevel, depth), (low+bevel, depth), (low, depth-bevel)], cuts)


def construct():
    for k in range(12):
        a = tau * k / 12
        end = a + tau / 12
        enamel('Midnight', a, end, .824, .982, .050, .022, 5)
        enamel('Bronze', a+.006, end-.006, .817, .854, .068, .011, 5)
        band('Gold', a+.009, end-.009, .823, .839, .075, cuts=5)
        band('Ceramic', a+.012, end-.012, .837, .842, .079, cuts=5)
        band('Tide', a+.021, end-.021, .872, .889, .058, cuts=5)
        band('Pearl', a+.021, end-.021, .878, .884, .060, cuts=5)
        enamel('Gold', a+.003, end-.003, .953, 1, .073, .012, 5)
        band('Ceramic', a+.019, end-.019, .977, .985, .076, cuts=5)
        # Twelve dark blue seats carry enamel markers of two lengths.
        for j in range(5):
            angle = a + (j+1) * tau / 72
            length = .044 if j == 2 else .022
            band('Gold' if j == 2 else 'Bronze', angle-.008, angle+.008,
                 .944-length, .944, .061)
        # A stepped divider, wider every third hour, with a luminous window.
        major = k % 3 == 0
        w = .051 if major else .034
        d = .751 if major else .786
        enamel('Bronze', a-w, a+w, d, 1.034, .109, .022, 2)
        enamel('Gold', a-w*.78, a+w*.78, d+.004, 1.026, .126, .012, 2)
        band('Midnight', a-w*.55, a+w*.55, .848, .991, .139, .023)
        band('Tide', a-w*.39, a+w*.39, .873, .97, .148, .023)
        band('Pearl', a-w*.18, a+w*.18, .882, .956, .151, .023)
        if major:
            enamel('Midnight', a-.024, a+.024, 1.032, 1.116, .044, .014)
            band('Tide', a-.011, a+.011, 1.062, 1.102, .05)
            for sign in (-1, 1):
                m = a + sign*.085
                enamel('Bronze', m-.014, m+.014, .99, 1.047, .073, .012)
                band('Ceramic', m-.009, m+.009, .997, 1.038, .081)


def finish(scene, label, components):
    pts, indices = [], []
    for coordinates, faces in components:
        offset = len(pts)
        pts.extend(coordinates)
        indices.extend([[i+offset for i in face] for face in faces])
    mesh = bpy.data.meshes.new(label)
    mesh.from_pydata(pts, [], indices)
    assert not mesh.validate(), label
    builder = bmesh.new()
    builder.from_mesh(mesh)
    assert all(e.is_manifold for e in builder.edges), label
    bmesh.ops.recalc_face_normals(builder, faces=list(builder.faces))
    bmesh.ops.triangulate(builder, faces=list(builder.faces))
    builder.to_mesh(mesh)
    builder.free()
    mesh.update()
    mat = bpy.data.materials.new(label)
    color, roughness, metallic = palette[label]
    def gamma(i):
        s = int(color[i:i+2],16)/255
        return s/12.92 if s <= .04045 else ((s+.055)/1.055)**2.4
    mat.diffuse_color = (gamma(0),gamma(2),gamma(4),1)
    if mat.node_tree is None:
        mat.use_nodes = True
    node = next(n for n in mat.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
    node.inputs['Base Color'].default_value = mat.diffuse_color
    node.inputs['Metallic'].default_value = metallic
    node.inputs['Roughness'].default_value = roughness
    if label in ('Tide','Pearl'):
        node.inputs['Emission Color'].default_value = mat.diffuse_color
        node.inputs['Emission Strength'].default_value = 1.0
    mesh.materials.append(mat)
    obj = bpy.data.objects.new(label, mesh)
    scene.collection.objects.link(obj)
    obj.select_set(True)
    return len(mesh.loop_triangles)


def main():
    if not (bpy.app.background and not bpy.data.filepath and '--factory-startup' in sys.argv):
        raise RuntimeError('Use a fresh background session with --factory-startup')
    scene = bpy.data.scenes.new('Aureole')
    bpy.context.window.scene = scene
    construct()
    assert set(surfaces) == set(palette)
    count = sum(finish(scene, name, pieces) for name, pieces in sorted(surfaces.items()))
    print('Aureole', count, 'triangles', sum(map(len, surfaces.values())), 'pieces')
    assert 4000 < count < 9500
    dest = Path(__file__).with_suffix('.glb')
    result = bpy.ops.export_scene.gltf(
        filepath=str(dest), export_format='GLB', use_selection=True, check_existing=False,
        export_yup=True, export_animations=False, export_texcoords=False, use_active_scene=True,
        export_normals=True, export_copyright='Solstice Drift')
    data = dest.read_bytes()
    assert 'FINISHED' in result and len(data) < 950000
    assert struct.unpack_from('<4sII', data) == (b'glTF',2,len(data))
    document = json.loads(data[20:20+struct.unpack_from('<I',data,12)[0]])
    assert len(document['meshes']) == len(palette)
    assert sum(document['accessors'][p['indices']]['count'] for mesh in document['meshes']
               for p in mesh['primitives']) == count * 3
    print('Verified', dest.name, len(data), 'bytes')


if __name__ == '__main__':
    main()
