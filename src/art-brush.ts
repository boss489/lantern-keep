// Every miniature is drawn in a 100-unit square with its anchor in the middle.
// Keep the path geometry immutable. Animation moves the brush, not its cache keys.
const paths = new Map<string, Path2D>()
type Paint = string | CanvasGradient
export const ink = '#17172f', gold = '#ffc44e', pearl = '#fff8d4'

export class Brush {
  constructor(readonly c: CanvasRenderingContext2D, x: number, y: number, size: number) {
    c.save()
    c.translate(x, y)
    c.scale(size / 100, size / 100)
    c.translate(-50, -50)
    c.lineCap = c.lineJoin = 'round'
  }
  finish() { this.c.restore() }
  private paint(path: Path2D, fill: Paint, edge: string, width: number) {
    const c = this.c
    if (fill) {
      c.fillStyle = fill
      c.fill(path)
    }
    if (edge && width > 0) {
      c.strokeStyle = edge
      c.lineWidth = width
      c.stroke(path)
    }
  }
  shape(d: string, fill: Paint, edge = ink, width = 4) {
    let path = paths.get(d)
    if (!path) {
      path = new Path2D(d)
      paths.set(d, path)
    }
    this.paint(path, fill, edge, width)
  }
  line(d: string, color: string, width: number) { this.shape(d, '', color, width) }
  oval(x: number, y: number, rx: number, ry: number, fill: Paint, edge = '', width = 4, angle = 0) {
    const path = new Path2D()
    path.ellipse(x,y,rx,ry,angle,0,Math.PI * 2)
    this.paint(path,fill,edge,width)
  }
  dot(x: number, y: number, r: number, fill: Paint, edge = '', width = 3) {
    this.oval(x,y,r,r,fill,edge,width)
  }
  glow(x: number, y: number, r: number, color: string) {
    const light = this.c.createRadialGradient(x,y,0,x,y,r)
    light.addColorStop(0,color+'ad')
    light.addColorStop(1,color+'00')
    this.dot(x,y,r,light)
  }
  gradient(y: number, end: number, ...colors: string[]) {
    const g = this.c.createLinearGradient(0,y,0,end)
    colors.forEach((s,i) => g.addColorStop(i / (colors.length - 1),s))
    return g
  }
  pair(draw: (side: number) => void) {
    draw(1)
    this.c.save()
    this.c.translate(100,0)
    this.c.scale(-1,1)
    draw(-1)
    this.c.restore()
  }
  withTransform(x: number,y: number,rotation: number,scale: number,draw: () => void) {
    const c = this.c
    c.save()
    c.translate(x,y)
    c.rotate(rotation)
    c.scale(scale,scale)
    draw()
    c.restore()
  }
  sparkle(x: number,y: number,r: number,color = pearl) {
    this.withTransform(x,y,0,r / 10,() =>
      this.shape('M0 -10Q1 -1 8 0Q1 1 0 10Q-1 1 -8 0Q-1 -1 0 -10Z',color,''))
  }
  shadow(rx: number, y = 90) {
    this.oval(50,y,rx,Math.min(rx * .3,9),'#08152858')
    this.oval(50,y,rx * .69,6,'#0b102950')
  }
}
