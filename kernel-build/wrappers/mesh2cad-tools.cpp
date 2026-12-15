// What the mesh-to-solid engine (src/mesh2cad) needs done on this side: settings of the kernel that are kept behind
// references, which the JavaScript bindings give no way to set.
#include <ShapeFix_Face.hxx>
#include <ShapeFix_Wire.hxx>
#include <TopoDS_Face.hxx>

class Mesh2CadTools {
public:
  // A face's wires put right while the edges it shares with its neighbours are left as they are: their 3D geometry
  // and topology belong to the neighbouring faces too (closing a "gap" by stretching one would tear them). Gaps,
  // connections, small and lacking edges, notches and tails are not touched; where edges overlap the vertex is
  // fattened, not the edge cut. Returns the face as fixed (null if it could not be).
  static TopoDS_Face FixFaceGently(const TopoDS_Face& face, double precision, double maxTolerance) {
    Handle(ShapeFix_Face) fix = new ShapeFix_Face(face);
    fix->SetPrecision(precision);
    fix->SetMaxTolerance(maxTolerance);
    Handle(ShapeFix_Wire) wire = fix->FixWireTool();
    wire->FixGaps3dMode() = 0;
    wire->FixConnectedMode() = 0;
    wire->FixSmallMode() = 0;
    wire->ModifyGeometryMode() = Standard_False;
    wire->FixLackingMode() = 0;
    wire->FixNotchedEdgesMode() = 0;
    wire->FixTailMode() = 0;
    fix->Perform();
    return fix->Face();
  }
};
