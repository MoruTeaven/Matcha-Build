import { App } from '@moruteaven/mocha-core';
import { taroAdapter } from '../../adapter';
import { View } from '@tarojs/components';

export default function Index() {
  return (
    <View>
      <App adapter={taroAdapter} />
    </View>
  );
}
