output "instance_id" {
  value = aws_instance.app.id
}

output "public_dns" {
  value = aws_instance.app.public_dns
}
