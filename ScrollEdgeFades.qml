import QtQuick
import qs.Commons
import qs.Commons as Commons
import qs.Ui

// Top and bottom scroll edge hints (surface-matched gradient + chevron) shared
// by the main store list and the Settings list.
Item {
  id: root

  required property Flickable flickable
  property bool active: true
  property color dim: Commons.Color.foreground
  property string fontFamily: Style.font.family

  anchors.fill: flickable

  Rectangle {
    anchors.top: parent.top
    anchors.left: parent.left
    anchors.right: parent.right
    height: Style.space(30)
    visible: root.active && root.flickable.interactive && !root.flickable.atYBeginning
    gradient: Gradient {
      GradientStop { position: 0.0; color: Commons.Color.popups.background }
      GradientStop {
        position: 1.0
        color: Qt.rgba(Commons.Color.popups.background.r,
                       Commons.Color.popups.background.g,
                       Commons.Color.popups.background.b, 0)
      }
    }

    Text {
      anchors.horizontalCenter: parent.horizontalCenter
      anchors.top: parent.top
      anchors.topMargin: Style.space(2)
      text: "\u{F077}"
      textFormat: Text.PlainText
      color: root.dim
      font.family: root.fontFamily
      font.pixelSize: Style.font.caption
    }
  }

  Rectangle {
    anchors.bottom: parent.bottom
    anchors.left: parent.left
    anchors.right: parent.right
    height: Style.space(30)
    visible: root.active && root.flickable.interactive && !root.flickable.atYEnd
    gradient: Gradient {
      GradientStop {
        position: 0.0
        color: Qt.rgba(Commons.Color.popups.background.r,
                       Commons.Color.popups.background.g,
                       Commons.Color.popups.background.b, 0)
      }
      GradientStop { position: 1.0; color: Commons.Color.popups.background }
    }

    Text {
      anchors.horizontalCenter: parent.horizontalCenter
      anchors.bottom: parent.bottom
      anchors.bottomMargin: Style.space(2)
      text: "\u{F078}"
      textFormat: Text.PlainText
      color: root.dim
      font.family: root.fontFamily
      font.pixelSize: Style.font.caption
    }
  }
}
