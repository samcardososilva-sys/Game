/**
 * Device Hardware Sensors & Media Integration:
 * - PTT Radio Microphone: getUserMedia({ audio: true }) — held strictly during PTT press and stopped immediately on release.
 * - On-demand Tactical Bodycam PIP: getUserMedia({ video: { width: 320, height: 240, frameRate: 15 } }) — OFF by default.
 * - Optional Geolocation checkpoint badge with silent fallback when permission is denied or unavailable.
 */
export class TacticalSensors {
  private pttStream: MediaStream | null = null;
  private bodycamStream: MediaStream | null = null;
  private geoWatchId: number | null = null;
  private gpsLabel = 'GPS OFF';

  async startPtt(): Promise<boolean> {
    if (this.pttStream) return true;
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) return false;
    try {
      this.pttStream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
      return true;
    } catch {
      return false;
    }
  }

  stopPtt() {
    if (this.pttStream) {
      for (const track of this.pttStream.getTracks()) {
        track.stop();
      }
      this.pttStream = null;
    }
  }

  async toggleBodycam(enable: boolean): Promise<MediaStream | null> {
    if (!enable) {
      this.stopBodycam();
      return null;
    }
    if (this.bodycamStream) return this.bodycamStream;
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) return null;
    try {
      this.bodycamStream = await navigator.mediaDevices.getUserMedia({
        video: {
          width: { ideal: 320 },
          height: { ideal: 240 },
          frameRate: { ideal: 15, max: 15 },
          facingMode: 'user',
        },
        audio: false,
      });
      return this.bodycamStream;
    } catch {
      return null;
    }
  }

  stopBodycam() {
    if (this.bodycamStream) {
      for (const track of this.bodycamStream.getTracks()) {
        track.stop();
      }
      this.bodycamStream = null;
    }
  }

  startGeolocation(onLabel: (label: string) => void) {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      this.gpsLabel = 'PORTO SUL • LOCAL';
      onLabel(this.gpsLabel);
      return;
    }
    try {
      this.geoWatchId = navigator.geolocation.watchPosition(
        (pos) => {
          const lat = pos.coords.latitude.toFixed(3);
          const lon = pos.coords.longitude.toFixed(3);
          this.gpsLabel = `GPS ${lat}, ${lon}`;
          onLabel(this.gpsLabel);
        },
        () => {
          this.gpsLabel = 'PORTO SUL • LOCAL';
          onLabel(this.gpsLabel);
        },
        { enableHighAccuracy: false, maximumAge: 15000, timeout: 5000 }
      );
    } catch {
      this.gpsLabel = 'PORTO SUL • LOCAL';
      onLabel(this.gpsLabel);
    }
  }

  getGpsLabel(): string {
    return this.gpsLabel;
  }

  dispose() {
    this.stopPtt();
    this.stopBodycam();
    if (this.geoWatchId !== null && typeof navigator !== 'undefined' && navigator.geolocation) {
      navigator.geolocation.clearWatch(this.geoWatchId);
      this.geoWatchId = null;
    }
  }
}
