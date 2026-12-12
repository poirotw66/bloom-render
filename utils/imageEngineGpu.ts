/// <reference types="@webgpu/types" />
import type { imagePlan } from './imageEngineCore';

// Each invocation owns one packed RGBA pixel. Release the readback and storage
// buffers per tile, and the device as soon as this image finishes.
export async function gpuColorFilter(plan: ReturnType<typeof imagePlan>) {
  const adapter = await navigator.gpu.requestAdapter();
  if (!adapter) return;
  const device = await adapter.requestDevice();
  try {
    const module = device.createShaderModule({
      code: `
      @group(0) @binding(0) var<storage,read_write> pixels:array<u32>;
      override brightness:f32;
      override contrast:f32;
      override saturation:f32;
      @compute @workgroup_size(128)
      fn main(@builtin(global_invocation_id) id:vec3<u32>){
        let i=id.x;
        if(i>=arrayLength(&pixels)){return;}
        let pixel=unpack4x8unorm(pixels[i]);
        let y=dot(pixel.rgb,vec3f(0.2126,0.7152,0.0722));
        let rgb=(mix(vec3f(y),pixel.rgb,saturation)-vec3f(0.5))*contrast+vec3f(0.5+brightness);
        pixels[i]=pack4x8unorm(vec4f(rgb,pixel.a));
      }`,
    });
    const { brightness, contrast, saturation } = plan;
    const pipeline = await device.createComputePipelineAsync({
      layout: 'auto',
      compute: { module, entryPoint: 'main', constants: { brightness, contrast, saturation } },
    });
    return {
      async apply(data: Uint8ClampedArray) {
        const size = data.byteLength;
        const buffer = device.createBuffer({
          size,
          usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC | GPUBufferUsage.COPY_DST,
        });
        const readback = device.createBuffer({
          size,
          usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST,
        });
        try {
          device.queue.writeBuffer(buffer, 0, data.buffer, data.byteOffset, data.byteLength);
          const group = device.createBindGroup({
            layout: pipeline.getBindGroupLayout(0),
            entries: [{ binding: 0, resource: { buffer } }],
          });
          const encoder = device.createCommandEncoder();
          const pass = encoder.beginComputePass();
          pass.setPipeline(pipeline);
          pass.setBindGroup(0, group);
          pass.dispatchWorkgroups(Math.ceil(size / (128 * 4)));
          pass.end();
          encoder.copyBufferToBuffer(buffer, 0, readback, 0, size);
          device.queue.submit([encoder.finish()]);
          await readback.mapAsync(GPUMapMode.READ);
          data.set(new Uint8Array(readback.getMappedRange()));
        } finally {
          readback.destroy();
          buffer.destroy();
        }
      },
      close: () => device.destroy(),
    };
  } catch (error) {
    device.destroy();
    throw error;
  }
}
