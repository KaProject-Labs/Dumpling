declare module "@novnc/novnc" {
  export default class RFB {
    constructor(
      target: HTMLElement,
      urlOrChannel: string | WebSocket,
      options?: {
        credentials?: { password?: string };
        wsProtocols?: string[];
      }
    );
    scaleViewport: boolean;
    resizeSession: boolean;
    viewOnly: boolean;
    addEventListener(type: string, listener: (e: CustomEvent) => void): void;
    disconnect(): void;
    sendCtrlAltDel(): void;
  }
}
