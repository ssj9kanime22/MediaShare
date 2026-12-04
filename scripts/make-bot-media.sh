#!/usr/bin/env bash
# Generates the shipped bot media library (bot-4 .. bot-9, wide + tall + thumbnails).
# Every clip has its own palette, motion and audio bed, so bot posts are visibly and
# audibly different from one another instead of reusing the same three templates.
set -euo pipefail
cd "$(dirname "$0")/.."
OUT=public/media
mkdir -p "$OUT"

FONT=""
for candidate in /usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf /usr/share/fonts/dejavu/DejaVuSans-Bold.ttf; do
  if [ -f "$candidate" ]; then FONT="$candidate"; break; fi
done

# n | c0 | c1 | seconds | audio root | title
themes=(
  "4|0x2b0b12|0xf97316|15|196|Blade of Dawn"
  "5|0x3b2a17|0xd9a44a|20|147|The Salt Road, 1402"
  "6|0x06131f|0x22d3ee|13|262|Ranked Clutch"
  "7|0x0b1f3a|0x93c5fd|18|330|Why Stars Twinkle"
  "8|0x140b22|0x8b5cf6|22|110|The Empty Hallway"
  "9|0x12200f|0xfacc15|16|175|Forest Morning"
)

for entry in "${themes[@]}"; do
  IFS='|' read -r n c0 c1 secs root title <<<"$entry"

  for shape in wide tall; do
    if [ "$shape" = wide ]; then SIZE=1280x720; W=1280; H=720; else SIZE=720x1280; W=720; H=1280; fi
    OUTFILE="$OUT/bot-${n}-${shape}.mp4"

    VF="drawbox=x=0:y=0:w=iw:h=ih:color=${c0}@0.35:t=fill,drawbox=x='(iw/6)+mod(t*140\,iw/2)':y='(ih/4)+mod(t*90\,ih/3)':w='iw/5':h='ih/6':color=${c1}@0.55:t=fill,drawbox=x='(iw/2)-mod(t*110\,iw/2)':y='(ih/2)+mod(t*60\,ih/4)':w='iw/7':h='ih/9':color=white@0.18:t=fill,vignette=PI/5"
    if [ -n "$FONT" ]; then
      ESC=$(printf '%s' "$title" | sed "s/:/\\\\:/g")
      VF="${VF},drawtext=fontfile=${FONT}:text='${ESC}':fontcolor=white@0.92:fontsize=$([ "$shape" = wide ] && echo 54 || echo 44):x=(w-text_w)/2:y=h*0.72:shadowcolor=black@0.55:shadowx=3:shadowy=3"
    fi

    ffmpeg -hide_banner -loglevel error -y \
      -f lavfi -i "gradients=s=${SIZE}:c0=${c0}:c1=${c1}:x0=0:y0=0:x1=${W}:y1=${H}:d=${secs}:speed=0.08" \
      -f lavfi -i "aevalsrc=0.18*sin(2*PI*${root}*t)+0.10*sin(2*PI*$((root * 3 / 2))*t)+0.06*sin(2*PI*$((root * 2))*t):d=${secs}:s=44100" \
      -vf "$VF" -af "afade=t=in:st=0:d=1.2,afade=t=out:st=$((secs - 1)):d=1,volume=0.9" \
      -c:v libx264 -preset veryfast -crf 31 -pix_fmt yuv420p -r 24 \
      -c:a aac -b:a 96k -shortest -movflags +faststart "$OUTFILE"
  done

  ffmpeg -hide_banner -loglevel error -y -ss 1.5 -i "$OUT/bot-${n}-wide.mp4" -frames:v 1 -q:v 4 "$OUT/bot-${n}-wide.jpg"
  echo "built bot-${n} ($title)"
done

ls -la "$OUT" | tail -20
