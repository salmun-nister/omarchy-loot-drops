pragma ComponentBehavior: Bound

import QtQuick
import QtQuick.Controls
import qs.Commons
import qs.Commons as Commons
import qs.Ui
import "Model.js" as Model

// In-panel Settings page: store watches, notification toggles, store-specific
// options, and general settings. Shares the main list's slot inside BarWidget.
Item {
  id: page

  required property var widget
  property real footerButtonHeight: Style.spacing.controlHeight

  readonly property real listContentHeight: settingsList.contentHeight
  readonly property real footerImplicitHeight: settingsFooter.implicitHeight

  // Settings geometry. Every row uses the same label->control gap, and the
  // controls sit on shared columns so switches, dropdowns and inputs line
  // up down the page.
  readonly property int settingsGap: Style.space(6)
  readonly property int settingsStoreLabel1: Style.space(56)
  readonly property int settingsStoreLabel2: Style.space(92)
  readonly property int settingsCol2X: Style.space(170)
  readonly property int settingsLabelColumn: Style.space(170)
  readonly property int settingsToggleWidth: Style.space(54)
  // ToggleSwitch draws its track inset by cursorPad so the hover ring fits
  // inside its own bounds; shifting the switch left by that inset lands the
  // track's left edge on the shared control column.
  readonly property int settingsTogglePad: Style.space(6)
  readonly property int settingsControlWidth: Style.space(96)

  ListView {
    id: settingsList
    anchors.top: parent.top
    anchors.bottom: settingsFooter.top
    anchors.left: parent.left
    anchors.right: parent.right
    anchors.leftMargin: Style.spacing.sm
    anchors.rightMargin: Style.spacing.sm
    clip: true
    model: page.widget.settingsRows()
    boundsBehavior: Flickable.StopAtBounds
    spacing: Style.spacing.sm
    flickableDirection: Flickable.VerticalFlick
    interactive: contentHeight > height

    ScrollBar.vertical: ScrollBar {
      policy: ScrollBar.AsNeeded
    }

    delegate: Item {
      id: settingRow
      required property var modelData
      required property int index
      width: settingsList.width
      readonly property bool isHeading: modelData.kind === "heading"
      // Layout height per kind, so contentHeight is real before layout.
      // Every non-heading row uses the control height, giving the General
      // section the same tight rhythm as the store sections while still
      // clearing a dropdown's hover border.
      height: isHeading ? Style.font.caption + Style.space(24)
        : Style.spacing.controlHeight

      Text {
        id: settingLabel
        anchors.left: parent.left
        anchors.leftMargin: Style.space(24) + page.widget.markSize + Style.space(8)
        anchors.verticalCenter: parent.verticalCenter
        visible: settingRow.isHeading
        textFormat: Text.PlainText
        text: (modelData.label || "").toUpperCase()
        color: page.widget.foreground
        font.family: page.widget.fontFamily
        font.pixelSize: Style.font.body
        font.bold: true
        font.letterSpacing: 1.0
        elide: Text.ElideRight
      }

      StoreMark {
        id: settingMark
        anchors.left: parent.left
        anchors.leftMargin: Style.space(24)
        anchors.verticalCenter: parent.verticalCenter
        visible: settingRow.isHeading
        active: settingRow.isHeading
        store: modelData.store || ""
        fallbackGlyph: "\u{F0AD}"
        epicSource: page.widget.pluginFile("assets/epic.svg")
        color: page.widget.dim
        fontFamily: page.widget.fontFamily
        size: page.widget.markSize
      }

      PanelSeparator {
        visible: settingRow.isHeading
        anchors.verticalCenter: parent.verticalCenter
        anchors.left: parent.left
        anchors.leftMargin: Style.spacing.sm
        anchors.right: settingMark.left
        anchors.rightMargin: Style.space(8)
        foreground: page.widget.foreground
        height: Style.space(2)
      }
      PanelSeparator {
        visible: settingRow.isHeading
        anchors.verticalCenter: parent.verticalCenter
        anchors.left: settingLabel.right
        anchors.leftMargin: Style.space(8)
        anchors.right: parent.right
        foreground: page.widget.foreground
        height: Style.space(2)
      }

      Row {
        anchors.left: parent.left
        anchors.leftMargin: page.widget.storeIndent
        anchors.verticalCenter: parent.verticalCenter
        spacing: page.settingsGap
        visible: modelData.kind === "toggle"

        Text {
          width: page.settingsLabelColumn
          anchors.verticalCenter: parent.verticalCenter
          textFormat: Text.PlainText
          text: (modelData.label || "") + ":"
          color: page.widget.foreground
          font.family: page.widget.fontFamily
          font.pixelSize: Style.font.bodySmall
          elide: Text.ElideRight
        }
        Item {
          width: generalToggle.implicitWidth - page.settingsTogglePad
          height: generalToggle.implicitHeight
          anchors.verticalCenter: parent.verticalCenter

          ToggleSwitch {
            id: generalToggle
            x: -page.settingsTogglePad
            anchors.verticalCenter: parent.verticalCenter
            checked: page.widget.settingsToggleChecked(modelData)
            foreground: page.widget.foreground
            accent: Commons.Color.accent
            onToggled: page.widget.settingsToggleFlip(modelData)
          }
        }
      }

      Row {
        id: pairedRow
        anchors.left: parent.left
        anchors.leftMargin: page.widget.storeIndent
        anchors.verticalCenter: parent.verticalCenter
        spacing: page.settingsGap
        readonly property bool isStoreRow: modelData.kind === "store"
        visible: isStoreRow || modelData.kind === "platforms"

        Text {
          width: page.settingsStoreLabel1
          anchors.verticalCenter: parent.verticalCenter
          textFormat: Text.PlainText
          text: pairedRow.isStoreRow ? "Enabled:" : "Android:"
          color: page.widget.foreground
          font.family: page.widget.fontFamily
          font.pixelSize: Style.font.bodySmall
        }
        ToggleSwitch {
          anchors.verticalCenter: parent.verticalCenter
          checked: pairedRow.isStoreRow
            ? page.widget.storesOn[modelData.store] === true
            : page.widget.epicMobileOn.android === true
          foreground: page.widget.foreground
          accent: Commons.Color.accent
          onToggled: {
            if (pairedRow.isStoreRow) page.widget.toggleStore(modelData.store)
            else page.widget.toggleEpicMobile("android")
          }
        }
        Item {
          width: page.settingsCol2X
            - page.settingsStoreLabel1 - page.settingsGap
            - page.settingsToggleWidth - page.settingsGap
        }
        Text {
          width: page.settingsStoreLabel2
          anchors.verticalCenter: parent.verticalCenter
          textFormat: Text.PlainText
          text: pairedRow.isStoreRow ? "Notifications:" : "iOS:"
          color: page.widget.foreground
          font.family: page.widget.fontFamily
          font.pixelSize: Style.font.bodySmall
        }
        ToggleSwitch {
          anchors.verticalCenter: parent.verticalCenter
          checked: pairedRow.isStoreRow
            ? page.widget.notifyOn[modelData.store] === true
            : page.widget.epicMobileOn.ios === true
          foreground: page.widget.foreground
          accent: Commons.Color.accent
          onToggled: {
            if (pairedRow.isStoreRow) page.widget.toggleBell(modelData.store)
            else page.widget.toggleEpicMobile("ios")
          }
        }
      }

      // Sensible dropdown for both ranged settings, with a Custom entry that
      // reveals a numeric-only input for schema-valid values between presets.
      Row {
        id: rangeRow
        anchors.left: parent.left
        anchors.leftMargin: page.widget.storeIndent
        anchors.verticalCenter: parent.verticalCenter
        spacing: page.settingsGap
        visible: modelData.kind === "sliderRefresh" || modelData.kind === "sliderNotify"

        readonly property bool isRefresh: modelData.kind === "sliderRefresh"
        readonly property int currentValue: isRefresh
          ? page.widget.refreshMinutes : page.widget.maxStoreNotifications
        readonly property var presets: isRefresh
          ? [30, 45, 60, 90, 120, 240, 360]
          : [0, 1, 2, 3, 4, 5]
        readonly property bool isPreset: presets.indexOf(currentValue) >= 0
        readonly property string syncedValue: isPreset ? String(currentValue) : "custom"

        Text {
          width: page.settingsLabelColumn
          anchors.verticalCenter: parent.verticalCenter
          textFormat: Text.PlainText
          text: rangeRow.isRefresh
            ? "Refresh interval (min):" : "Store notification limit:"
          color: page.widget.foreground
          font.family: page.widget.fontFamily
          font.pixelSize: Style.font.bodySmall
        }

        Dropdown {
          id: rangeDropdown
          width: page.settingsControlWidth
          label: ""
          showLabel: false
          property bool userChoseCustom: false
          readonly property bool customSelected: userChoseCustom || !rangeRow.isPreset
          value: userChoseCustom ? "custom" : rangeRow.syncedValue
          options: rangeRow.isRefresh
            ? [{ value: "30", label: "30m" }, { value: "45", label: "45m" },
               { value: "60", label: "1h" }, { value: "90", label: "1.5h" },
               { value: "120", label: "2h" }, { value: "240", label: "4h" },
               { value: "360", label: "6h" },
               { value: "custom", label: "Custom" }]
            : [{ value: "0", label: "No limit" }, { value: "1", label: "1" },
               { value: "2", label: "2" }, { value: "3", label: "3" },
               { value: "4", label: "4" }, { value: "5", label: "5" },
               { value: "custom", label: "Custom" }]
          foreground: page.widget.foreground
          fontFamily: page.widget.fontFamily

          function resyncValue() {
            rangeDropdown.value = Qt.binding(function() {
              return rangeDropdown.userChoseCustom ? "custom" : rangeRow.syncedValue
            })
          }

          onChanged: {
            if (value === "custom") {
              rangeDropdown.userChoseCustom = true
            } else {
              rangeDropdown.userChoseCustom = false
              if (rangeRow.isRefresh)
                page.widget.persist({ refreshMinutes: Model.normalizeRefreshMinutes(Number(value)) })
              else
                page.widget.persist({ maxStoreNotifications: Model.normalizeMaxStoreNotifications(Number(value)) })
            }
            resyncValue()
          }

          Connections {
            target: rangeRow
            function onCurrentValueChanged() {
              if (rangeRow.isPreset) rangeDropdown.userChoseCustom = false
              rangeDropdown.resyncValue()
            }
          }
        }

        EntryField {
          id: customField
          anchors.verticalCenter: parent.verticalCenter
          width: Style.space(52)
          height: Style.spacing.controlHeight
          verticalPadding: Style.spacing.controlPaddingY
          visible: rangeDropdown.customSelected
          text: String(rangeRow.currentValue)
          fontFamily: page.widget.fontFamily
          foreground: page.widget.foreground
          accent: Commons.Color.accent
          python: page.widget.python
          cappedRun: page.widget.cappedRun
          maximumLength: 3
          placeholderText: rangeRow.isRefresh ? "30–720" : "0–20"
          acceptInput: function(value) { return /^[0-9]*$/.test(value) }
          function resetCustomField() {
            text = Qt.binding(function() { return String(rangeRow.currentValue) })
            if (rangeRow.isPreset) {
              rangeDropdown.userChoseCustom = false
              rangeDropdown.resyncValue()
            }
          }
          onActiveFocusChanged: page.widget.noteEditor(customField, activeFocus)
          onCancelled: {
            resetCustomField()
            page.widget.leaveEditor(customField)
          }
          onEditingFinished: function(explicit) {
            var raw = String(text).trim()
            if (/^\d+$/.test(raw)) {
              var n = Number(raw)
              if (rangeRow.isRefresh)
                page.widget.persist({ refreshMinutes: Model.normalizeRefreshMinutes(n) })
              else
                page.widget.persist({ maxStoreNotifications: Model.normalizeMaxStoreNotifications(n) })
              resetCustomField()
            } else if (explicit) {
              // Keep drafts intact on implicit focus loss so a clipboard picker paste can land.
              resetCustomField()
            }
            if (explicit) page.widget.leaveEditor(customField)
          }
        }
      }

      Row {
        anchors.left: parent.left
        anchors.leftMargin: page.widget.storeIndent
        anchors.verticalCenter: parent.verticalCenter
        spacing: page.settingsGap
        visible: modelData.kind === "country"

        Text {
          width: page.settingsLabelColumn
          anchors.verticalCenter: parent.verticalCenter
          textFormat: Text.PlainText
          text: (modelData.label || "") + ":"
          color: page.widget.foreground
          font.family: page.widget.fontFamily
          font.pixelSize: Style.font.bodySmall
          elide: Text.ElideRight
        }

        EntryField {
          id: countryField
          anchors.verticalCenter: parent.verticalCenter
          width: page.settingsControlWidth
          height: Style.spacing.controlHeight
          text: page.widget.country
          placeholderText: "e.g. US"
          fontFamily: page.widget.fontFamily
          foreground: page.widget.foreground
          accent: Commons.Color.accent
          python: page.widget.python
          cappedRun: page.widget.cappedRun
          maximumLength: 2
          sanitize: function(value) { return Model.countryInput(value) }
          acceptInput: function(value) { return /^[A-Z]*$/.test(value) }
          onActiveFocusChanged: page.widget.noteEditor(countryField, activeFocus)
          onCancelled: {
            text = Qt.binding(function() { return page.widget.country })
            page.widget.leaveEditor(countryField)
          }
          onEditingFinished: function(explicit) {
            var raw = String(text).trim()
            if (!explicit && raw.length !== 2) return
            if (raw.length === 0 || raw.length === 2) {
              var clean = Model.normalizeCountry(raw)
              if (clean !== page.widget.country) {
                page.widget.persist({ country: clean })
                page.widget.onCountryUpdated()
              }
            }
            text = Qt.binding(function() { return page.widget.country })
            if (explicit) page.widget.leaveEditor(countryField)
          }
        }
      }
    }
  }

  ScrollEdgeFades {
    flickable: settingsList
    active: page.visible
    dim: page.widget.dim
    fontFamily: page.widget.fontFamily
    z: 2
  }

  Column {
    id: settingsFooter
    anchors.left: parent.left
    anchors.right: parent.right
    anchors.bottom: parent.bottom
    anchors.leftMargin: Style.spacing.sm
    anchors.rightMargin: Style.spacing.sm
    spacing: Style.space(6)
    topPadding: Style.space(8)

    PanelSeparator {
      id: settingsFooterRule
      width: parent.width
      foreground: page.widget.foreground
    }

    Item {
      width: parent.width
      implicitHeight: page.footerButtonHeight

      Button {
        anchors.horizontalCenter: parent.horizontalCenter
        anchors.verticalCenter: parent.verticalCenter
        text: "Exit Settings"
        bordered: true
        foreground: page.widget.footerInk
        accent: Commons.Color.accent
        fontFamily: page.widget.fontFamily
        fontSize: Style.font.caption
        tooltipText: "Back to the store list"
        onClicked: page.widget.exitSettings()
      }
    }
  }
}
