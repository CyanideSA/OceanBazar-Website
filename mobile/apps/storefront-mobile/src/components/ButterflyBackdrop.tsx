import React from 'react';
import { Image, StyleSheet, View } from 'react-native';

const BUTTERFLY_URI = 'https://bloomingbuy.shop/brand/blooming-butterfly.png';
const WALLPAPER_URI = 'https://bloomingbuy.shop/brand/butterfly-wallpaper-bg.png';

const SCATTER_ITEMS = [
  { top: 18,  left: -10,  size: 74, rotate: '-20deg', flip: false, opacity: 0.22 },
  { top: 72,  right: -6,  size: 62, rotate: '22deg',  flip: true,  opacity: 0.20 },
  { top: 180, left: 14,   size: 48, rotate: '16deg',  flip: true,  opacity: 0.18 },
  { top: 245, right: 12,  size: 82, rotate: '-18deg', flip: false, opacity: 0.19 },
  { top: 370, left: -8,   size: 68, rotate: '-24deg', flip: false, opacity: 0.20 },
  { top: 440, right: -4,  size: 54, rotate: '24deg',  flip: true,  opacity: 0.20 },
  { top: 560, left: 10,   size: 60, rotate: '15deg',  flip: true,  opacity: 0.18 },
  { top: 640, right: 8,   size: 76, rotate: '-16deg', flip: false, opacity: 0.20 },
  { top: 770, left: -6,   size: 66, rotate: '-22deg', flip: false, opacity: 0.18 },
  { top: 860, right: 6,   size: 58, rotate: '20deg',  flip: true,  opacity: 0.19 },
];

export default function ButterflyBackdrop() {
  return (
    <View pointerEvents="none" style={styles.layer}>
      {/* Soft tiled luxury butterfly wallpaper texture */}
      <Image source={{ uri: WALLPAPER_URI }} style={styles.wallpaperTop} resizeMode="cover" />
      <Image source={{ uri: WALLPAPER_URI }} style={styles.wallpaperBottom} resizeMode="cover" />

      {/* Scattered iconic Blooming Buy butterflies */}
      {SCATTER_ITEMS.map((item, i) => (
        <Image
          key={i}
          source={{ uri: BUTTERFLY_URI }}
          resizeMode="contain"
          style={[
            styles.butterfly,
            {
              top: item.top,
              left: item.left,
              right: item.right,
              width: item.size,
              height: item.size * 0.8,
              opacity: item.opacity,
              transform: [
                { rotate: item.rotate },
                ...(item.flip ? [{ scaleX: -1 }] : []),
              ],
            },
          ]}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  layer: {
    ...StyleSheet.absoluteFillObject,
    overflow: 'hidden',
  },
  wallpaperTop: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 520,
    opacity: 0.85,
  },
  wallpaperBottom: {
    position: 'absolute',
    top: 520,
    left: 0,
    right: 0,
    height: 520,
    opacity: 0.85,
  },
  butterfly: {
    position: 'absolute',
  },
});
