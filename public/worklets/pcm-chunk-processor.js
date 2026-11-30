class PcmChunkProcessor extends AudioWorkletProcessor {
  constructor(options) {
    super();
    const configuredChunkSize =
      options &&
      options.processorOptions &&
      typeof options.processorOptions.chunkSize === 'number'
        ? options.processorOptions.chunkSize
        : 4096;

    this.chunkSize = Math.max(512, configuredChunkSize);
    this.buffer = new Float32Array(this.chunkSize);
    this.offset = 0;
    this.stopped = false;

    this.port.onmessage = (event) => {
      if (event.data === 'stop') {
        this.stopped = true;
      }
    };
  }

  process(inputs) {
    if (this.stopped) {
      return false;
    }

    const input = inputs[0];
    if (!input || input.length === 0) {
      return true;
    }

    const primaryChannel = input[0];
    if (!primaryChannel || primaryChannel.length === 0) {
      return true;
    }

    const channelCount = input.length;
    const frameCount = primaryChannel.length;

    for (let i = 0; i < frameCount; i++) {
      let sample = primaryChannel[i];
      if (channelCount > 1) {
        let sum = sample;
        for (let ch = 1; ch < channelCount; ch++) {
          sum += input[ch] ? input[ch][i] || 0 : 0;
        }
        sample = sum / channelCount;
      }

      this.buffer[this.offset++] = sample;

      if (this.offset >= this.chunkSize) {
        const completed = this.buffer;
        this.buffer = new Float32Array(this.chunkSize);
        this.offset = 0;
        this.port.postMessage(
          { samples: completed },
          [completed.buffer]
        );
      }
    }

    return true;
  }
}

registerProcessor('pcm-chunk-processor', PcmChunkProcessor);
