import { buildGreeting } from '@mocha/core';
import { Text, View } from '@tarojs/components';

export default function Index() {
  return (
    <View>
      <Text>{buildGreeting('小程序')}</Text>
    </View>
  );
}
