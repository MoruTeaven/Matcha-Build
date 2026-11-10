import { buildGreeting } from '@moruteaven/mocha-core';
import { taroAdapter } from '../../adapter';
import { Text, View } from '@tarojs/components';

export default function Index() {
  return (
    <View>
      <Text>{buildGreeting(taroAdapter.label)}</Text>
    </View>
  );
}
