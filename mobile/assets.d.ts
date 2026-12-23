declare module '*.ttf' {
  const font: number;
  export default font;
}

declare module '*.webp' {
  import type { ImageSourcePropType } from 'react-native';

  const image: ImageSourcePropType;
  export default image;
}
