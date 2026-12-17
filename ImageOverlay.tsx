import React, { useState } from 'react';
import { View, StyleSheet, Image, TouchableOpacity, Dimensions } from 'react-native';

interface ImageOverlayProps {
  visible: boolean;
  imagePath?: any;
  tintColor?: string;
}

export const ImageOverlay: React.FC<ImageOverlayProps> = ({ 
  visible, 
  imagePath,
  tintColor
}) => {
  const imagePaths = [
    require('./assets/quanshen/1.png'),
    require('./assets/quanshen/2.png'),
    require('./assets/quanshen/3.png'),
    require('./assets/quanshen/5.png'),
    require('./assets/quanshen/6.png'),
    require('./assets/quanshen/7.png'),
  ];

  const [currentImageIndex, setCurrentImageIndex] = useState(0);
  const currentImage = imagePath || imagePaths[currentImageIndex];

  const nextImage = () => {
    setCurrentImageIndex((prevIndex) => (prevIndex + 1) % imagePaths.length);
  };

  if (!visible) return null;

  return (
    <View style={styles.overlayContainer} pointerEvents="box-none">
      <TouchableOpacity 
        style={styles.imageContainer}
        onPress={nextImage}
        activeOpacity={1}
      >
        <Image
          source={currentImage}
          style={[
            styles.overlayImage,
            tintColor ? { tintColor } : null
          ]}
          resizeMode="contain"
        />
      </TouchableOpacity>
    </View>
  );
};

const styles = StyleSheet.create({
  overlayContainer: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 30,
  },
  imageContainer: {
    flex: 1,
  },
  overlayImage: {
    width: '100%',
    height: '100%',
    opacity: 0.8,
  },
});