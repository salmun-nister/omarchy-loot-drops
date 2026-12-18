import QtQuick
import QtQuick.Effects
import qs.Commons
import qs.Commons as Commons
import qs.Ui
import "Model.js" as Model

// Store logo beside a section heading: Nerd Font glyph for Steam, GOG, and
// Amazon (or an optional fallback glyph for non-store headings), and the
// bundled monochrome SVG colorized to the theme for Epic.
Item {
  id: mark

  property string store: ""
  property bool active: true
  property string fallbackGlyph: ""
  property string epicSource: ""
  property color color: Commons.Color.foreground
  property string fontFamily: Style.font.family
  property int size: Style.font.heading

  readonly property bool isEpic: active && store === "epic"

  width: size
  height: size

  Text {
    anchors.centerIn: parent
    visible: mark.active && !mark.isEpic
    textFormat: Text.PlainText
    text: mark.store ? (Model.STORE_GLYPHS[mark.store] || "") : mark.fallbackGlyph
    color: mark.color
    font.family: mark.fontFamily
    font.pixelSize: mark.size
  }

  Image {
    id: epicLogo
    anchors.fill: parent
    // Only an active Epic heading loads the asset and allocates an offscreen
    // texture layer; recycled non-Epic rows must not trigger it.
    source: mark.isEpic ? mark.epicSource : ""
    fillMode: Image.PreserveAspectFit
    sourceSize.width: Math.round(width * Screen.devicePixelRatio)
    sourceSize.height: Math.round(height * Screen.devicePixelRatio)
    visible: false
    layer.enabled: mark.isEpic
  }

  MultiEffect {
    anchors.fill: epicLogo
    source: epicLogo
    visible: mark.isEpic
    colorization: 1.0
    colorizationColor: mark.color
  }
}
