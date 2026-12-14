import path from 'node:path';
import fs from 'node:fs';
import { execSync } from 'node:child_process';

const BASE_DIR = 'E:/Future Center/Future-Center/video_production';
const FFMPEG_BIN = 'E:/Future Center/Future-Center/bin/ffmpeg.exe';
const RAW_DIR = path.join(BASE_DIR, 'raw');
const OVERLAYS_DIR = path.join(BASE_DIR, 'overlays');
const WORK_DIR = path.join(BASE_DIR, 'work');
const AUDIO_DIR = path.join(BASE_DIR, 'audio');
const FINAL_OUTPUT = path.join(BASE_DIR, 'Future_Center_Showcase_1080p.mp4');

if (!fs.existsSync(WORK_DIR)) {
  fs.mkdirSync(WORK_DIR, { recursive: true });
}

function getDuration(filePath) {
  try {
    const cmd = `"${FFMPEG_BIN}" -i "${filePath}"`;
    execSync(cmd, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  } catch (err) {
    const stderr = err.stderr ? err.stderr.toString() : err.message || '';
    const match = stderr.match(/Duration:\s*(\d+):(\d+):(\d+(?:\.\d+)?)/);
    if (match) {
      return parseInt(match[1]) * 3600 + parseInt(match[2]) * 60 + parseFloat(match[3]);
    }
  }
  return 0;
}

async function main() {
  console.log('========================================================');
  console.log('STARTING BROADCAST-QUALITY 1080x1920 VIDEO COMPOSITING');
  console.log('========================================================');

  const scenes = [
    { id: 0, file: 'scene0_notification.webm', type: 'mobile_intro' },
    { id: 1, file: 'scene1_hero_programs.webm', type: 'mobile', overlay: 'overlay_1.png' },
    { id: 2, file: 'scene2_care_guide_quiz.webm', type: 'mobile', overlay: 'overlay_2.png' },
    { id: 3, file: 'scene3_stories_lightbox.webm', type: 'mobile', overlay: 'overlay_3.png' },
    { id: 4, file: 'scene4_booking_qr.webm', type: 'mobile', overlay: 'overlay_4.png' },
    { id: 5, file: 'scene5_admin_pulse_agenda.webm', type: 'desktop', overlay: 'overlay_5.png' },
    { id: 6, file: 'scene6_patient_crm_rx.webm', type: 'desktop', overlay: 'overlay_6.png' },
  ];

  const renderedScenes = [];

  for (const s of scenes) {
    const rawPath = path.join(RAW_DIR, s.file);
    const outScene = path.join(WORK_DIR, `scene_${s.id}_master.mp4`);

    if (!fs.existsSync(rawPath)) {
      console.error(`Missing input for scene ${s.id}: ${rawPath}`);
      continue;
    }

    const duration = getDuration(rawPath);
    console.log(`\nRendering Master Scene ${s.id} (${s.type}) - ${duration.toFixed(1)}s`);

    let cmd = '';

    if (s.type === 'mobile_intro') {
      // Scene 0: Mobile notification opening framed in luxury dark emerald background
      const filterComplex = `
        color=c=#021812:s=1080x1920:d=${duration}[bg];
        [0:v]scale=720:1440:force_original_aspect_ratio=decrease,pad=736:1456:(ow-iw)/2:(oh-ih)/2:color=#042f22[device];
        [bg][device]overlay=172:232[vout]
      `.replace(/\s+/g, ' ');

      cmd = `"${FFMPEG_BIN}" -y -i "${rawPath}" -filter_complex "${filterComplex}" -map "[vout]" -c:v libx264 -pix_fmt yuv420p -r 30 -preset fast -b:v 5000k "${outScene}"`;
    } else if (s.type === 'mobile') {
      // Mobile screen: scaled to 700x1400 with 716x1416 frame pad, overlaid with branded overlay PNG
      const overlayPath = path.join(OVERLAYS_DIR, s.overlay);
      const filterComplex = `
        color=c=#021812:s=1080x1920:d=${duration}[bg];
        [0:v]scale=700:1400:force_original_aspect_ratio=decrease,pad=716:1416:(ow-iw)/2:(oh-ih)/2:color=#042f22[device];
        [bg][device]overlay=182:240[v1];
        [v1][1:v]overlay=0:0[vout]
      `.replace(/\s+/g, ' ');

      cmd = `"${FFMPEG_BIN}" -y -i "${rawPath}" -i "${overlayPath}" -filter_complex "${filterComplex}" -map "[vout]" -c:v libx264 -pix_fmt yuv420p -r 30 -preset fast -b:v 5000k "${outScene}"`;
    } else if (s.type === 'desktop') {
      // Desktop screen: scaled to 980x612 with 1000x632 pad, overlaid with branded overlay PNG
      const overlayPath = path.join(OVERLAYS_DIR, s.overlay);
      const filterComplex = `
        color=c=#021812:s=1080x1920:d=${duration}[bg];
        [0:v]scale=980:612:force_original_aspect_ratio=decrease,pad=1000:632:(ow-iw)/2:(oh-ih)/2:color=#042f22[device];
        [bg][device]overlay=40:560[v1];
        [v1][1:v]overlay=0:0[vout]
      `.replace(/\s+/g, ' ');

      cmd = `"${FFMPEG_BIN}" -y -i "${rawPath}" -i "${overlayPath}" -filter_complex "${filterComplex}" -map "[vout]" -c:v libx264 -pix_fmt yuv420p -r 30 -preset fast -b:v 5000k "${outScene}"`;
    }

    execSync(cmd, { stdio: 'inherit' });
    renderedScenes.push(outScene);
  }

  // Scene 7: Grand Finale Outro Card (6 seconds)
  console.log('\nRendering Grand Finale Outro Scene 7 (6.0s)...');
  const outroOverlay = path.join(OVERLAYS_DIR, 'overlay_outro.png');
  const outroScene = path.join(WORK_DIR, 'scene_7_outro.mp4');
  const outroCmd = `"${FFMPEG_BIN}" -y -loop 1 -i "${outroOverlay}" -c:v libx264 -t 6 -pix_fmt yuv420p -r 30 -vf "fade=t=out:st=4.5:d=1.5" -b:v 5000k "${outroScene}"`;
  execSync(outroCmd, { stdio: 'inherit' });
  renderedScenes.push(outroScene);

  // Concat all 8 scenes
  console.log('\nConcatenating All Rendered Scenes...');
  const concatList = path.join(WORK_DIR, 'concat_list.txt');
  const listContent = renderedScenes.map((f) => `file '${f.replace(/\\/g, '/')}'`).join('\n');
  fs.writeFileSync(concatList, listContent, 'utf8');

  const mergedVideo = path.join(WORK_DIR, 'merged_visuals.mp4');
  const concatCmd = `"${FFMPEG_BIN}" -y -f concat -safe 0 -i "${concatList}" -c copy "${mergedVideo}"`;
  execSync(concatCmd, { stdio: 'inherit' });

  const totalVideoDuration = getDuration(mergedVideo);
  console.log(`\nMerged Visuals Total Duration: ${totalVideoDuration.toFixed(1)}s`);

  // Audio Mixing
  console.log('\nCompositing Soundtrack & Sound Effects...');
  const bgMusic = path.join(AUDIO_DIR, 'bg_music_main.mp3');
  const whoosh = path.join(AUDIO_DIR, 'whoosh.wav');
  const ding = path.join(AUDIO_DIR, 'ding_success.mp3');

  // Calculate transition timestamps based on actual rendered scenes
  const durations = renderedScenes.map((f) => getDuration(f));
  let runningTime = 0;
  const timestamps = [];
  for (let i = 0; i < durations.length - 1; i++) {
    runningTime += durations[i];
    timestamps.push(runningTime);
  }

  console.log('Scene Transition Timestamps:', timestamps.map((t) => `${t.toFixed(1)}s`).join(', '));

  const fadeOutStart = Math.max(0, totalVideoDuration - 3.5).toFixed(1);

  // Audio Filter Graph:
  // [1:a] Background music: looped/trimmed, volume 0.82, fade in 1.5s, fade out last 3.5s
  // [2:a] Ding SFX at Scene 0 (t=1.0s)
  // [3:a] Whooshes at each transition point
  // [2:a] Ding SFX at Scene 4 (QR booking confirmation)
  const qrPassTime = (timestamps[3] || 80) + 12; // Around the time QR pass confirms

  let audioFilter = `
    [1:a]volume=0.82,afade=t=in:st=0:d=1.5,afade=t=out:st=${fadeOutStart}:d=3.5[bgm];
    [2:a]volume=0.85,adelay=1000|1000[ding_intro];
    [2:a]volume=0.85,adelay=${Math.round(qrPassTime * 1000)}|${Math.round(qrPassTime * 1000)}[ding_qr];
  `;

  // Add whooshes at transitions
  const whooshInputs = [];
  for (let i = 0; i < Math.min(timestamps.length, 6); i++) {
    const ms = Math.round(timestamps[i] * 1000);
    audioFilter += `[3:a]volume=0.65,adelay=${ms}|${ms}[w${i}];`;
    whooshInputs.push(`[w${i}]`);
  }

  const allAudioInputs = `[bgm][ding_intro][ding_qr]${whooshInputs.join('')}`;
  const totalInputs = 3 + whooshInputs.length;
  audioFilter += `${allAudioInputs}amix=inputs=${totalInputs}:duration=first:dropout_transition=2[aout]`;

  const finalRenderCmd = `"${FFMPEG_BIN}" -y -i "${mergedVideo}" -i "${bgMusic}" -i "${ding}" -i "${whoosh}" -filter_complex "${audioFilter.replace(/\s+/g, ' ')}" -map 0:v -map "[aout]" -c:v copy -c:a aac -b:a 256k -shortest "${FINAL_OUTPUT}"`;

  console.log('\nExporting Final Broadcast Showcase Video (1080x1920 Full HD)...');
  execSync(finalRenderCmd, { stdio: 'inherit' });

  console.log('\n========================================================');
  console.log('SHOWCASE VIDEO EXPORTED SUCCESSFULLY!');
  console.log(`Path: ${FINAL_OUTPUT}`);
  console.log('========================================================');
}

main().catch(console.error);
