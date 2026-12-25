# Device profiles

Describe a device you make or sell, test it here, then send it to be checked. After that, every business uses it with no setup.

| Kind of device | The open standard it uses | How it connects |
|---|---|---|
| barcode_scanner | hid_keyboard, serial | usb, bluetooth |
| bump_bar | hid_keyboard | usb, bluetooth |
| camera | onvif, rtsp, uvc | usb, network |
| feedback_buttons | hid_keyboard, mqtt | usb, bluetooth, network |
| fingerprint_reader | reader_export, lynkdriver_profile | usb, bluetooth, serial |
| label_printer | zpl, epl, pdf | usb, bluetooth, network |
| number_board | led_sign_protocols, browser | usb, network, serial |
| pager_base | serial, lynkdriver_profile | usb, network, serial |
| receipt_printer | esc_pos, system_print | usb, bluetooth, network, serial |
| scale | scale_output | usb, serial, bluetooth |
| speaker | audio, sip | usb, bluetooth, audio_jack, network |

```json
{
  "maker": "Acme",
  "model": "S-1",
  "kind": "scale",
  "ways": [
    "usb"
  ],
  "standard": "scale_output",
  "read": {
    "from": 7,
    "length": 8,
    "decimals": 0,
    "unit": "kg"
  },
  "samples": [
    {
      "line": "ST,GS,   1.250kg",
      "grams": 1250
    },
    {
      "line": "ST,GS,   0.005kg",
      "grams": 5
    },
    {
      "line": "ST,GS,  12.000kg",
      "grams": 12000
    }
  ]
}
```

1. Everything is filled in

2. The standard fits the device

3. Every sample gives the right weight

4. Nothing in it opens, pays or is a program

5. No other profile has this model

A device that takes payments, opens doors or controls power cannot have a profile.

LynkOmni checks and signs every profile. After any change, it is tested and checked again.

Read next: https://lynkomni.com/developers/docs/practice.md
