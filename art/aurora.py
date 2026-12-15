"""Generate public/aurora.glb with Blender in background mode."""
import bpy
import math
from pathlib import Path
from math import sin, cos, pi

bpy.ops.object.select_all(action="SELECT")
bpy.ops.object.delete()
# Bake the vertical streaks into a small reusable RGBA texture.
width, height = 512, 96
texture = bpy.data.images.new("Printed aurora", width, height, alpha=True)
pixels = []
for j in range(height):
    v = j / (height - 1)
    for i in range(width):
        u = i / (width - 1)
        streak = (.55 + .20 * sin(i * .83) + .13 * cos(i * .37) + .09 * sin(i * 2.71))
        edge = min(1., u * 12, (1-u) * 12, v * 16)
        alpha = edge * (1-v)**1.8 * streak
        pixels.extend((.43 + .35*v, .94 - .32*v, .76 + .23*v, alpha))
texture.pixels[:] = pixels
texture.pack()
mat = bpy.data.materials.new("Mint ink")
mat.use_nodes = True
image = mat.node_tree.nodes.new("ShaderNodeTexImage")
image.image = texture
shader = mat.node_tree.nodes.get("Principled BSDF")
for output, socket in [("Color", "Base Color"), ("Alpha", "Alpha")]:
    mat.node_tree.links.new(image.outputs[output], shader.inputs[socket])
for layer in range(2):
    verts, faces = [], []
    for i in range(97):
        u = i/96
        x = (u-.5)*16
        y = sin(2*pi*u+layer*.9)*1.5 + layer*.85
        z = .15 + .72*sin(2*pi*u-.7+layer*.7) + .38*sin(4*pi*u+layer)
        height_at_u = 1.4 + .45*cos(2*pi*u+layer)
        verts.extend([(x,y,z),(x+.6,y+.28,z+height_at_u)])
        if i: faces.append((2*i-2,2*i,2*i+1,2*i-1))
    mesh = bpy.data.meshes.new("Curtain")
    mesh.from_pydata(verts, [], faces)
    uv = mesh.uv_layers.new()
    for loop in mesh.loops:
        i = loop.vertex_index
        uv.data[loop.index].uv = ((i//2)/96, i%2)
    obj = bpy.data.objects.new("Aurora fold", mesh)
    bpy.context.collection.objects.link(obj)
    mesh.materials.append(mat)
out = Path(__file__).resolve().parents[1] / "public" / "aurora.glb"
bpy.ops.export_scene.gltf(filepath=str(out), export_format="GLB")
