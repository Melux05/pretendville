import { CanvasTexture, LinearMipmapLinearFilter, Mesh, MeshBasicMaterial, PlaneGeometry, SRGBColorSpace } from "three";

const WIDTH = 1024, HEIGHT = 2048, CELL_W = 512, CELL_H = 64;
const PER_SHEET = (WIDTH / CELL_W) * (HEIGHT / CELL_H);
interface Sheet { context: CanvasRenderingContext2D; texture: CanvasTexture; material: MeshBasicMaterial; used: number }

export interface Sign { mesh: Mesh; write: (text: string, background: string) => void }

/** The big rooftop sign of a landmark. It has its own texture, so it stays sharp up close. */
export function landmarkSign(text: string, color: string, width: number, height: number): Mesh {
  const canvas = document.createElement("canvas");
  canvas.width = 1024;
  canvas.height = Math.round((1024 * height) / width);
  const context = canvas.getContext("2d")!;
  context.fillStyle = color;
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.fillStyle = "#ffffff";
  context.textAlign = "center";
  context.textBaseline = "middle";
  context.font = `800 ${Math.round(canvas.height * 0.72)}px "Overpass Variable", system-ui, sans-serif`;
  context.fillText(text, canvas.width / 2, canvas.height * 0.55, canvas.width * 0.9);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 4;
  return new Mesh(new PlaneGeometry(width, height), new MeshBasicMaterial({ map: texture }));
}

/** Name boards. Many names share one texture, so two hundred signs stay cheap. */
export class Signs {
  private sheets: Sheet[] = [];

  private sheet(): Sheet {
    const last = this.sheets.at(-1);
    if (last && last.used < PER_SHEET) return last;
    const canvas = document.createElement("canvas");
    canvas.width = WIDTH;
    canvas.height = HEIGHT;
    const texture = new CanvasTexture(canvas);
    texture.colorSpace = SRGBColorSpace;
    texture.minFilter = LinearMipmapLinearFilter;
    texture.anisotropy = 4;
    const sheet = { context: canvas.getContext("2d")!, texture, material: new MeshBasicMaterial({ map: texture }), used: 0 };
    this.sheets.push(sheet);
    return sheet;
  }

  /** Makes a board one unit wide. Scale the mesh to the width you need. */
  create(): Sign {
    const sheet = this.sheet();
    const cell = sheet.used++;
    const x = (cell % 2) * CELL_W, y = Math.floor(cell / 2) * CELL_H;
    const geometry = new PlaneGeometry(1, CELL_H / CELL_W);
    const uv = geometry.getAttribute("uv");
    for (let i = 0; i < uv.count; i++) {
      uv.setXY(i, (x + 1 + uv.getX(i) * (CELL_W - 2)) / WIDTH, 1 - (y + 1 + (1 - uv.getY(i)) * (CELL_H - 2)) / HEIGHT);
    }
    const write = (label: string, color: string) => {
      const { context, texture } = sheet;
      const [r, g, b] = [1, 3, 5].map((at) => parseInt(color.slice(at, at + 2), 16)) as [number, number, number];
      const light = r * 0.299 + g * 0.587 + b * 0.114 > 150;
      context.fillStyle = color;
      context.fillRect(x, y, CELL_W, CELL_H);
      context.strokeStyle = light ? "rgba(38,43,74,.55)" : "rgba(255,255,255,.75)";
      context.lineWidth = 4;
      context.strokeRect(x + 6, y + 6, CELL_W - 12, CELL_H - 12);
      context.fillStyle = light ? "#262b4a" : "#ffffff";
      context.textAlign = "center";
      context.textBaseline = "middle";
      let size = 40;
      do context.font = `800 ${size}px "Overpass Variable", system-ui, sans-serif`;
      while (context.measureText(label).width > CELL_W - 44 && --size > 14);
      context.fillText(label, x + CELL_W / 2, y + CELL_H / 2 + 4, CELL_W - 44);
      texture.needsUpdate = true;
    };
    return { mesh: new Mesh(geometry, sheet.material), write };
  }
}
