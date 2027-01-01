import * as React from 'react'
import { Body, Container, Head, Heading, Hr, Html, Img, Preview, Section, Text } from 'react-email'

interface OtpTemplateProps {
  code: string
  logoUrl?: string
}

const SLUG = 'Dianwo'

export const OtpTemplate: React.FC<OtpTemplateProps> = (props) => {
  const code = props.code || '{{.Code}}'

  return (
    <Html>
      <Head />
      <Body>
        <Preview>邮箱验证码</Preview>
        <Container>
          {props.logoUrl ? (
            <Section
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                marginTop: 32,
                marginBottom: 32,
              }}
            >
              <Img src={props.logoUrl} width="240" alt="Logo" />
            </Section>
          ) : null}
          <Heading
            style={{
              fontSize: 24,
              fontWeight: 'bold',
            }}
          >
            验证您的电子邮箱
          </Heading>

          <Text style={{ margin: 0 }}>您好！感谢您使用 {SLUG}。</Text>
          <Text style={{ margin: 0 }}>
            我们需要确认此操作确实由您本人发起，请在系统提示时输入以下验证码。
          </Text>
          <Section
            style={{
              backgroundColor: 'rgba(0,0,0,0.05)',
              textAlign: 'center',
              borderRadius: '6px',
              marginRight: 'auto',
              marginLeft: 'auto',
              maxWidth: '320px',
              marginTop: 16,
              marginBottom: 16,
            }}
          >
            <Text
              style={{
                color: '#333',
                fontSize: '36px',
                fontWeight: 'bold',
                letterSpacing: '6px',
                lineHeight: 1.5,
              }}
            >
              {code}
            </Text>
          </Section>
          <Text style={{ margin: 0 }}>此验证码有效时间为 5 分钟。</Text>
          <Hr style={{ marginTop: 16, marginBottom: 16 }} />
          <Text
            style={{
              color: '#666',
              margin: 0,
            }}
          >
            如果您没有注册 {SLUG}，请忽略此电子邮件。
          </Text>
        </Container>
      </Body>
    </Html>
  )
}

export default OtpTemplate
